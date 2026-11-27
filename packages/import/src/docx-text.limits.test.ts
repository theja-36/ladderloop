import { describe, expect, it } from "vite-plus/test";
import { zipSync } from "fflate";
import { extractDocxText } from "./docx-text";

const docx = (body: string, extra: Record<string, Uint8Array> = {}) =>
	Buffer.from(
		zipSync({
			"word/document.xml": new TextEncoder().encode(`<w:document><w:body>${body}</w:body></w:document>`),
			...extra,
		}),
	);

describe("DOCX reading limits", () => {
	it("reads an ordinary résumé quickly", () => {
		const text = extractDocxText(docx("<w:p><w:r><w:t>Dana Example</w:t></w:r></w:p>".repeat(200)));
		expect(text).toContain("Dana Example");
	});

	it("refuses a body that inflates past 8 MB (a few tiny zipped kilobytes can claim far more) before reading it", () => {
		const bomb = docx("<w:p><w:r><w:t>hello world</w:t></w:r></w:p>".repeat(250_000));
		expect(bomb.length).toBeLessThan(100_000);
		expect(() => extractDocxText(bomb)).toThrow("DOCX document content is too large.");
	});

	it("keeps the largest body it accepts well under the time a hostile file could otherwise hold the server", () => {
		// About 7 MB of XML: accepted, and read in a couple of seconds at most on a developer machine.
		const started = performance.now();
		extractDocxText(docx("<w:p><w:r><w:t>hello world</w:t></w:r></w:p>".repeat(160_000)));
		expect(performance.now() - started).toBeLessThan(6000);
	});
});
