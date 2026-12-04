import { describe, expect, it } from "vite-plus/test";
import { CsvStream } from "./csv-stream";

const read = (chunks: string[]) => {
	const stream = new CsvStream();
	return [...chunks.flatMap((chunk) => stream.push(chunk)), ...stream.finish()];
};

const text = '﻿a,b\r\n"x, y","say ""hi"""\r\n"line\nbreak",z\n\n last,row';
const expected = [
	["a", "b"],
	["x, y", 'say "hi"'],
	["line\nbreak", "z"],
	[" last", "row"],
];

describe("streaming CSV reader", () => {
	it("reads quotes, doubled quotes, line breaks inside quotes, a byte-order mark and a missing final newline", () => {
		expect(read([text])).toEqual(expected);
	});

	it("gives the same records however the input is cut into chunks", () => {
		for (const size of [1, 2, 3, 5, 7, 11]) {
			const chunks = Array.from({ length: Math.ceil(text.length / size) }, (_, i) =>
				text.slice(i * size, (i + 1) * size),
			);
			expect(read(chunks)).toEqual(expected);
		}
	});
});
