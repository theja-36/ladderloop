import { crc32, deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import { htmlTableRows, rowsToCsv, xlsxRows } from "./table-files";

/** A minimal zip writer for the test: enough to build a synthetic .xlsx the way Excel stores it. */
function zip(files: Record<string, string>) {
	const locals: Buffer[] = [];
	const centrals: Buffer[] = [];
	let offset = 0;
	for (const [name, text] of Object.entries(files)) {
		const raw = Buffer.from(text, "utf8");
		const data = deflateRawSync(raw);
		const nameBytes = Buffer.from(name, "utf8");
		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(20, 4);
		local.writeUInt16LE(8, 8);
		local.writeUInt32LE(crc32(raw), 14);
		local.writeUInt32LE(data.length, 18);
		local.writeUInt32LE(raw.length, 22);
		local.writeUInt16LE(nameBytes.length, 26);
		const central = Buffer.alloc(46);
		central.writeUInt32LE(0x02014b50, 0);
		central.writeUInt16LE(20, 4);
		central.writeUInt16LE(20, 6);
		central.writeUInt16LE(8, 10);
		central.writeUInt32LE(crc32(raw), 16);
		central.writeUInt32LE(data.length, 20);
		central.writeUInt32LE(raw.length, 24);
		central.writeUInt16LE(nameBytes.length, 28);
		central.writeUInt32LE(offset, 42);
		locals.push(local, nameBytes, data);
		centrals.push(central, nameBytes);
		offset += local.length + nameBytes.length + data.length;
	}
	const directory = Buffer.concat(centrals);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(Object.keys(files).length, 8);
	end.writeUInt16LE(Object.keys(files).length, 10);
	end.writeUInt32LE(directory.length, 12);
	end.writeUInt32LE(offset, 16);
	return new Uint8Array(Buffer.concat([...locals, directory, end]));
}

describe("xlsxRows", () => {
	it("reads the first sheet's shared and inline text, numbers and gaps, in column order", () => {
		const workbook = zip({
			"xl/workbook.xml": '<workbook><sheets><sheet name="Export" sheetId="1" r:id="rId1"/></sheets></workbook>',
			"xl/_rels/workbook.xml.rels":
				'<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
			"xl/sharedStrings.xml":
				"<sst><si><t>Employer Name</t></si><si><t>Total</t></si><si><t>Fictional &amp; Sons Limited</t></si><si><r><t>Split </t></r><r><t>Text Ltd</t></r></si></sst>",
			"xl/worksheets/sheet1.xml":
				'<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
				'<row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>8</v></c></row>' +
				'<row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3" t="inlineStr"><is><t>note</t></is></c><c r="C3"><v>1</v></c></row></sheetData></worksheet>',
		});
		expect(xlsxRows(workbook)).toEqual([
			["Employer Name", "", "Total"],
			["Fictional & Sons Limited", "", "8"],
			["Split Text Ltd", "note", "1"],
		]);
	});

	it("refuses a file that is not a workbook", () => {
		expect(() => xlsxRows(new Uint8Array([1, 2, 3, 4]))).toThrow(/not an Excel/);
	});
});

describe("htmlTableRows", () => {
	it("joins tables with the same headings into one list and reads cell text only", () => {
		const page = `<html><body><script>alert(1)</script>
			<table><tr><th>Organisation</th><th>KVK (Chamber of Commerce) number</th></tr>
			<tr><td>Fictional <b>Bakery</b> B.V.</td><td>12345678</td></tr></table>
			<table><tr><th>Organisation</th><th>KVK (Chamber of Commerce) number</th></tr>
			<tr><td>Kanaal &amp; Co</td><td>87654321</td></tr></table></body></html>`;
		const rows = htmlTableRows(page);
		expect(rows).toEqual([
			["Organisation", "KVK (Chamber of Commerce) number"],
			["Fictional Bakery B.V.", "12345678"],
			["Kanaal & Co", "87654321"],
		]);
		expect(rowsToCsv(rows)).toBe(
			"Organisation,KVK (Chamber of Commerce) number\nFictional Bakery B.V.,12345678\nKanaal & Co,87654321",
		);
		expect(rowsToCsv([['a "quoted", name', "x"]])).toBe('"a ""quoted"", name",x');
	});
});
