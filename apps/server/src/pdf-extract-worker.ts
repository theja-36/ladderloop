import { parentPort, workerData } from "node:worker_threads";
import { extractPdfCore } from "@reactive-resume/api/features/resume/pdf-extract-core";

// Runs one PDF extraction on its own thread (see packages/api/src/features/resume/pdf-analysis.ts). The parent
// terminates this thread at a hard deadline, so a document that never lets this loop yield costs one thread, not the
// server. It receives the bytes and sends back plain data; it has no database handle and an empty environment.
const { data, name, size, operatorBudgetMs, deadlineMs } = workerData as {
	data: Uint8Array;
	name: string;
	size: number;
	operatorBudgetMs: number;
	deadlineMs: number;
};

try {
	const raw = await extractPdfCore({ data, name, size, operatorBudgetMs, signal: AbortSignal.timeout(deadlineMs) });
	parentPort?.postMessage({ ok: true, raw });
} catch {
	parentPort?.postMessage({ ok: false });
}
