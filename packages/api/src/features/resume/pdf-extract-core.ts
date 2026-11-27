import { harvestPdfDocument } from "@reactive-resume/resume/ats-pdf";

/**
 * The pdf.js and harvesting work, free of any server concern, so the same code runs inside the isolated worker
 * thread in production and in-process where no worker file exists (unit tests, `tsx`). Input is already size and
 * signature checked by the caller.
 */
export async function extractPdfCore(input: {
	data: Uint8Array;
	name: string;
	size: number;
	operatorBudgetMs: number;
	signal: AbortSignal;
}) {
	const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
	// pdfjs 6 has no eval-based font loading or scripting option left to switch off (`isEvalSupported` is gone from its
	// types); the old class of bug behind CVE-2024-4367 is removed by the version, which a test pins.
	const task = getDocument({ data: input.data, fontExtraProperties: true, useSystemFonts: false });
	const cancel = () => {
		void task.destroy().catch(() => {});
	};
	input.signal.addEventListener("abort", cancel, { once: true });
	try {
		input.signal.throwIfAborted();
		const document = await task.promise;
		return await harvestPdfDocument(document, {
			file: { name: input.name, sizeBytes: input.size, magicBytesOk: true },
			signal: input.signal,
			operatorBudgetMs: input.operatorBudgetMs,
		});
	} finally {
		input.signal.removeEventListener("abort", cancel);
		await task.destroy().catch(() => {});
	}
}
