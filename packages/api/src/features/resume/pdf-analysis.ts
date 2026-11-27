import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { ORPCError } from "@orpc/server";
import { extractPdfCore } from "./pdf-extract-core";

// PDF parsing is the one place the server reads a complicated, attacker-shaped format. pdf.js runs on the calling
// thread in Node, and a small hostile file can keep it busy far longer than any timer can interrupt: measured on a
// developer laptop, a nested-graphics-state PDF of 80 KB took 15 seconds and one of 200 KB did not finish in minutes,
// and the 45-second timeout never fired because the event loop never got to run it (docs/security-parsing.md).
// So production extraction runs in a worker thread that is hard-terminated at a deadline, memory-limited, and given no
// environment variables (so no secrets), and a few at a time at most.
export const MAX_CONCURRENT_PDF_EXTRACTIONS = 3;
/** The hard stop for one extraction, including a worker stuck in a loop. */
export const PDF_EXTRACTION_DEADLINE_MS = 30_000;
const WORKER_MEMORY_MB = 512;
let deadlineMs = PDF_EXTRACTION_DEADLINE_MS;

let activeExtractions = 0;

let workerFile = fileURLToPath(new URL("./pdf-extract-worker.mjs", import.meta.url));

/** Tests only: point at a fixture worker and shorten the deadline. */
export function configurePdfExtractionForTests(options: { workerFile?: string; deadlineMs?: number } = {}) {
	workerFile = options.workerFile ?? fileURLToPath(new URL("./pdf-extract-worker.mjs", import.meta.url));
	deadlineMs = options.deadlineMs ?? PDF_EXTRACTION_DEADLINE_MS;
}

type WorkerMessage = { ok: true; raw: Awaited<ReturnType<typeof extractPdfCore>> } | { ok: false };

const refuse = (cause?: unknown) =>
	new ORPCError("BAD_REQUEST", {
		message: "The PDF could not be read. Use an unencrypted PDF with a readable text layer.",
		...(cause ? { cause } : {}),
	});

function runInWorker(
	data: Uint8Array,
	file: { name: string; size: number },
	operatorBudgetMs: number,
	signal?: AbortSignal,
) {
	return new Promise<Awaited<ReturnType<typeof extractPdfCore>>>((resolve, reject) => {
		const worker = new Worker(workerFile, {
			workerData: { data, name: file.name, size: file.size, operatorBudgetMs, deadlineMs },
			transferList: [data.buffer as ArrayBuffer],
			// Nothing from this process's environment (database URL, auth and encryption secrets) is visible inside.
			env: {},
			resourceLimits: { maxOldGenerationSizeMb: WORKER_MEMORY_MB, maxYoungGenerationSizeMb: 64, stackSizeMb: 4 },
		});
		let settled = false;
		const finish = (done: () => void) => {
			if (settled) return;
			settled = true;
			clearTimeout(deadline);
			signal?.removeEventListener("abort", onAbort);
			void worker.terminate();
			done();
		};
		// The backstop: `terminate()` stops a worker even while it is inside a loop it never yields from.
		const deadline = setTimeout(() => finish(() => reject(refuse("deadline"))), deadlineMs);
		const onAbort = () => finish(() => reject(signal?.reason ?? refuse("aborted")));
		signal?.addEventListener("abort", onAbort, { once: true });
		worker.once("message", (message: WorkerMessage) =>
			finish(() => (message.ok ? resolve(message.raw) : reject(refuse()))),
		);
		worker.once("error", (error) => finish(() => reject(refuse(error))));
		worker.once("exit", () => finish(() => reject(refuse("worker exited"))));
	});
}

/** Server adapter for the same bounded extraction used by the browser's checker and importer. */
export async function extractPdf(file: File, signal?: AbortSignal, operatorBudgetMs = 30_000) {
	if (activeExtractions >= MAX_CONCURRENT_PDF_EXTRACTIONS)
		throw new ORPCError("TOO_MANY_REQUESTS", {
			message: "The server is busy reading other PDFs. Try again in a moment.",
		});
	activeExtractions++;
	try {
		const data = new Uint8Array(await file.arrayBuffer());
		if (file.size > 25_000_000 || ![0x25, 0x50, 0x44, 0x46].every((byte, index) => data[index] === byte)) {
			throw new ORPCError("BAD_REQUEST", { message: "Provide a PDF no larger than 25 MB." });
		}
		if (existsSync(workerFile)) {
			return await runInWorker(data, { name: file.name, size: file.size }, operatorBudgetMs, signal);
		}
		// No worker file: unit tests and `tsx` run from source. A production build must always have it.
		if (process.env.NODE_ENV === "production")
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "PDF reading is not available on this server." });
		const timeout = AbortSignal.timeout(deadlineMs);
		const aborted = signal ? AbortSignal.any([signal, timeout]) : timeout;
		try {
			return await extractPdfCore({ data, name: file.name, size: file.size, operatorBudgetMs, signal: aborted });
		} catch (cause) {
			throw refuse(cause);
		}
	} finally {
		activeExtractions--;
	}
}
