/**
 * Reads the tables governments publish their sponsor lists in, without third-party packages: the first sheet of an
 * Excel workbook (.xlsx, a zip of XML parts, read with Node's own zlib) and the tables of a saved web page (.html).
 * The result is rows of text, turned into CSV for the sponsor importer. Nothing here runs code from the file: formulas,
 * macros and scripts are ignored, and only cell text is read.
 */
import { inflateRawSync } from "node:zlib";

export const MAX_TABLE_FILE_BYTES = 60 * 1024 * 1024;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const decodeEntities = (text: string) =>
	text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
		if (name[0] === "#") {
			const code = name[1]?.toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
			return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole;
		}
		return ENTITIES[name.toLowerCase()] ?? whole;
	});

// --- zip ------------------------------------------------------------------------------------------------------------

/** The named entries of a zip archive, inflated. Only stored and deflated entries are supported, as Excel writes. */
function unzip(bytes: Uint8Array, wanted: (name: string) => boolean): Map<string, Buffer> {
	const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	// End of central directory: signature 0x06054b50, searched from the end (a comment may follow it).
	let end = -1;
	for (let at = buffer.length - 22; at >= Math.max(0, buffer.length - 22 - 0xffff); at--)
		if (buffer.readUInt32LE(at) === 0x06054b50) {
			end = at;
			break;
		}
	if (end === -1) throw new Error("This is not an Excel (.xlsx) file.");
	const count = buffer.readUInt16LE(end + 10);
	let at = buffer.readUInt32LE(end + 16);
	const out = new Map<string, Buffer>();
	for (let index = 0; index < count; index++) {
		if (buffer.readUInt32LE(at) !== 0x02014b50) throw new Error("The .xlsx file is damaged.");
		const method = buffer.readUInt16LE(at + 10);
		const compressed = buffer.readUInt32LE(at + 20);
		const nameLength = buffer.readUInt16LE(at + 28);
		const extraLength = buffer.readUInt16LE(at + 30);
		const commentLength = buffer.readUInt16LE(at + 32);
		const local = buffer.readUInt32LE(at + 42);
		const name = buffer.toString("utf8", at + 46, at + 46 + nameLength);
		at += 46 + nameLength + extraLength + commentLength;
		if (!wanted(name)) continue;
		const dataStart = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
		const data = buffer.subarray(dataStart, dataStart + compressed);
		if (method === 0) out.set(name, Buffer.from(data));
		else if (method === 8) out.set(name, inflateRawSync(data, { maxOutputLength: 512 * 1024 * 1024 }));
		else throw new Error("The .xlsx file uses a compression this reader does not support. Save it as CSV instead.");
	}
	return out;
}

// --- xlsx -----------------------------------------------------------------------------------------------------------

const textOf = (xml: string) =>
	decodeEntities([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((match) => match[1] ?? "").join(""));

const columnIndex = (reference: string) => {
	const letters = /^([A-Z]+)/.exec(reference)?.[1] ?? "A";
	let index = 0;
	for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
	return index - 1;
};

/** The rows of the workbook's first sheet, as text. Empty trailing cells are kept so every row lines up. */
export function xlsxRows(bytes: Uint8Array): string[][] {
	const parts = unzip(
		bytes,
		(name) =>
			name === "xl/sharedStrings.xml" ||
			name === "xl/workbook.xml" ||
			name === "xl/_rels/workbook.xml.rels" ||
			name.startsWith("xl/worksheets/sheet"),
	);
	const shared = [...(parts.get("xl/sharedStrings.xml")?.toString("utf8") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(
		(match) => textOf(match[1] ?? ""),
	);
	// The first sheet in the workbook's order, through its relationship id.
	const workbook = parts.get("xl/workbook.xml")?.toString("utf8") ?? "";
	const relations = parts.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "";
	const firstId = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(workbook)?.[1];
	const target = firstId
		? (new RegExp(`<Relationship\\b[^>]*Id="${firstId}"[^>]*Target="([^"]+)"`).exec(relations)?.[1] ??
			new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${firstId}"`).exec(relations)?.[1])
		: undefined;
	const sheetName = target ? `xl/${target.replace(/^\/?xl\//, "")}` : "xl/worksheets/sheet1.xml";
	const sheet = (parts.get(sheetName) ?? parts.get("xl/worksheets/sheet1.xml"))?.toString("utf8");
	if (!sheet) throw new Error("The workbook has no sheet to read.");

	const rows: string[][] = [];
	for (const row of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
		const cells: string[] = [];
		for (const cell of (row[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
			const attributes = cell[1] ?? "";
			const body = cell[2] ?? "";
			const reference = /\br="([A-Z]+\d+)"/.exec(attributes)?.[1];
			const type = /\bt="([^"]+)"/.exec(attributes)?.[1];
			const value = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
			const text =
				type === "s"
					? (shared[Number(value)] ?? "")
					: type === "inlineStr"
						? textOf(body)
						: decodeEntities(value ?? "");
			const index = reference ? columnIndex(reference) : cells.length;
			while (cells.length < index) cells.push("");
			cells[index] = text;
		}
		rows.push(cells);
	}
	const width = Math.max(0, ...rows.map((row) => row.length));
	return rows.map((row) => [...row, ...Array.from({ length: width - row.length }, () => "")]);
}

// --- html -----------------------------------------------------------------------------------------------------------

const cellText = (html: string) =>
	decodeEntities(
		html
			.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
			.replace(/<br\s*\/?>/gi, " ")
			.replace(/<[^>]+>/g, ""),
	)
		.replaceAll(/\s+/g, " ")
		.trim();

/**
 * The rows of every table on a saved web page, in page order, as one list. A table whose first row has the same
 * headings as the first table's continues it (the Dutch register splits one list into several tables); other header
 * rows are dropped.
 */
export function htmlTableRows(html: string): string[][] {
	const rows: string[][] = [];
	let header: string | null = null;
	for (const table of html.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
		for (const row of table[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
			const isHeading = /<th\b/i.test(row[1] ?? "");
			const cells = [...(row[1] ?? "").matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((cell) =>
				cellText(cell[1] ?? ""),
			);
			if (cells.length === 0) continue;
			if (isHeading) {
				const key = cells.join("|").toLowerCase();
				if (header === null) {
					header = key;
					rows.push(cells);
				}
				continue;
			}
			rows.push(cells);
		}
	}
	return rows;
}

// --- csv ------------------------------------------------------------------------------------------------------------

const csvCell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
export const rowsToCsv = (rows: string[][]) => rows.map((row) => row.map(csvCell).join(",")).join("\n");

/**
 * A downloaded register file as CSV text: an Excel workbook's first sheet, a saved web page's tables, or the file
 * itself when it is already CSV. Excel and HTML are read whole, so they must fit in `MAX_TABLE_FILE_BYTES`.
 */
export function tableFileText(fileName: string, bytes: Uint8Array): string {
	if (bytes.byteLength > MAX_TABLE_FILE_BYTES)
		throw new Error("This file is too large. Save it as CSV and import it with the command-line import instead.");
	const lower = fileName.toLowerCase();
	if (lower.endsWith(".xlsx")) return rowsToCsv(xlsxRows(bytes));
	if (lower.endsWith(".html") || lower.endsWith(".htm"))
		return rowsToCsv(htmlTableRows(new TextDecoder().decode(bytes)));
	return new TextDecoder().decode(bytes);
}
