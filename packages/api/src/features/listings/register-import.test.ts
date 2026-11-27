import { describe, expect, it } from "vite-plus/test";
import { parseCsv, parseRegisterCsv } from "./register-import";

describe("sponsor register CSV import", () => {
	it("handles quotes, doubled quotes, line breaks inside quotes and a byte-order mark", () => {
		expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n"line\nbreak",z\n')).toEqual([
			["a", "b"],
			["x, y", 'say "hi"'],
			["line\nbreak", "z"],
		]);
	});

	it("finds columns by header name, not position", () => {
		const rows = parseRegisterCsv(
			"Route,Town/City,Organisation Name,Type & Rating\nSkilled Worker,Leeds,Example Fictional Ltd,Worker (A rating)\n",
		);
		expect(rows).toEqual([
			{ organisation: "Example Fictional Ltd", route: "Skilled Worker", rating: "Worker (A rating)" },
		]);
	});

	it("drops blank names and exact duplicates, and keeps different routes", () => {
		const rows = parseRegisterCsv(
			"Organisation Name,Route\nAcme Fictional,Skilled Worker\nacme fictional,Skilled Worker\nAcme Fictional,Global Business Mobility\n,Skilled Worker\n",
		);
		expect(rows.map((row) => row.route)).toEqual(["Skilled Worker", "Global Business Mobility"]);
	});

	it("refuses a file without an organisation column or without content", () => {
		expect(() => parseRegisterCsv("Name of thing,Route\nA,B\n")).toThrow(/organisation column/);
		expect(() => parseRegisterCsv("")).toThrow(/empty/);
	});
});
