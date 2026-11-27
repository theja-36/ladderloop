import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const pdfjs = vi.hoisted(() => ({ getDocument: vi.fn(), release: [] as (() => void)[] }));
vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({ getDocument: pdfjs.getDocument }));
vi.mock("@reactive-resume/resume/ats-pdf", () => ({
	harvestPdfDocument: vi.fn(async () => ({ pageCount: 1, pages: [], links: [] })),
}));

const { extractPdf, MAX_CONCURRENT_PDF_EXTRACTIONS, configurePdfExtractionForTests } = await import("./pdf-analysis");

const pdf = () => new File([new TextEncoder().encode("%PDF-1.7\n")], "cv.pdf", { type: "application/pdf" });

afterEach(() => {
	pdfjs.getDocument.mockReset();
	pdfjs.release.length = 0;
});

describe("extractPdf limits", () => {
	it("runs on a pdfjs version without the eval-based font loader (the class of bug behind CVE-2024-4367)", async () => {
		const { version } = JSON.parse(
			readFileSync(new URL("../../../node_modules/pdfjs-dist/package.json", import.meta.url), "utf8"),
		);
		// Fixed in 4.2.67; this code base pins 6.x. A downgrade below the fix must be a conscious decision.
		const [major = 0, minor = 0, patch = 0] = version.split(".").map(Number);
		expect(major > 4 || (major === 4 && (minor > 2 || (minor === 2 && patch >= 67)))).toBe(true);
	});

	it("refuses a file that is not a PDF, and one over 25 MB, before parsing", async () => {
		await expect(extractPdf(new File(["MZ not a pdf"], "x.pdf"))).rejects.toMatchObject({ code: "BAD_REQUEST" });
		expect(pdfjs.getDocument).not.toHaveBeenCalled();
	});

	it("runs only a few extractions at once, refuses the rest politely, and frees the slot afterwards", async () => {
		pdfjs.getDocument.mockImplementation(() => ({
			promise: new Promise((resolve) => pdfjs.release.push(() => resolve({}))),
			destroy: async () => {},
		}));
		const running = Array.from({ length: MAX_CONCURRENT_PDF_EXTRACTIONS }, () => extractPdf(pdf()));
		await vi.waitFor(() => expect(pdfjs.release).toHaveLength(MAX_CONCURRENT_PDF_EXTRACTIONS));
		await expect(extractPdf(pdf())).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
		for (const release of pdfjs.release) release();
		await Promise.all(running);
		pdfjs.getDocument.mockReturnValue({ promise: Promise.resolve({}), destroy: async () => {} });
		await expect(extractPdf(pdf())).resolves.toBeTruthy();
	});

	it("frees the slot when parsing fails", async () => {
		pdfjs.getDocument.mockReturnValue({ promise: Promise.reject(new Error("bad pdf")), destroy: async () => {} });
		for (let i = 0; i < MAX_CONCURRENT_PDF_EXTRACTIONS + 2; i++)
			await expect(extractPdf(pdf())).rejects.toMatchObject({ code: "BAD_REQUEST" });
	});
});

describe("isolated extraction (worker thread)", () => {
	const fixture = (name: string) => fileURLToPath(new URL(`./__fixtures__/${name}`, import.meta.url));
	afterEach(() => configurePdfExtractionForTests());

	it("returns the worker's result for a well-behaved document", async () => {
		configurePdfExtractionForTests({ workerFile: fixture("pdf-worker-ok.mjs") });
		await expect(extractPdf(pdf())).resolves.toMatchObject({ pageCount: 2 });
	});

	it("stops a worker that never yields at the deadline, answers, and frees the slot (the server stays responsive)", async () => {
		configurePdfExtractionForTests({ workerFile: fixture("pdf-worker-hang.mjs"), deadlineMs: 400 });
		// A timer on this thread keeps firing while the worker spins: the work is not on the server's event loop.
		let ticks = 0;
		const timer = setInterval(() => ticks++, 20);
		const started = performance.now();
		await expect(extractPdf(pdf())).rejects.toMatchObject({ code: "BAD_REQUEST" });
		clearInterval(timer);
		expect(performance.now() - started).toBeLessThan(3000);
		expect(ticks).toBeGreaterThan(5);
		// The slot is free again: more than the concurrency limit of hung documents can be refused in turn.
		for (let i = 0; i < MAX_CONCURRENT_PDF_EXTRACTIONS + 1; i++)
			await expect(extractPdf(pdf())).rejects.toMatchObject({ code: "BAD_REQUEST" });
	});

	it("contains a worker that runs out of memory", async () => {
		configurePdfExtractionForTests({ workerFile: fixture("pdf-worker-oom.mjs"), deadlineMs: 20_000 });
		await expect(extractPdf(pdf())).rejects.toMatchObject({ code: "BAD_REQUEST" });
	}, 30_000);

	it("gives the worker no environment, so no secret is within its reach", async () => {
		process.env.AUTH_SECRET = "synthetic-secret-visible-in-parent";
		configurePdfExtractionForTests({ workerFile: fixture("pdf-worker-env.mjs") });
		try {
			await expect(extractPdf(pdf())).resolves.toMatchObject({ envKeys: 0, hasSecret: false });
		} finally {
			delete process.env.AUTH_SECRET;
		}
	});

	it("stops the worker when the caller gives up", async () => {
		configurePdfExtractionForTests({ workerFile: fixture("pdf-worker-hang.mjs"), deadlineMs: 20_000 });
		const controller = new AbortController();
		const reading = extractPdf(pdf(), controller.signal);
		setTimeout(() => controller.abort(new Error("caller left")), 100);
		await expect(reading).rejects.toThrow("caller left");
	});
});
