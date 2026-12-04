import type { DbOrTx } from "@reactive-resume/db/client";
import { and, eq } from "drizzle-orm";
import * as tables from "@reactive-resume/db/schema";
import { sponsorNameKeys } from "@reactive-resume/utils/sponsor-name";
import { generateId } from "@reactive-resume/utils/string";
import { SAMPLE_REGISTER_NAME } from "./sample-data";
import { normalizeName } from "./text";

export type RegisterRow = { organisation: string; route: string | null; rating: string | null };
export type RegisterMeta = {
	/** ISO 3166-1 alpha-2 market the register covers. */
	market: string;
	registerName: string;
	/** Where the operator downloaded the file. Shown to people as the evidence link. */
	sourceUrl: string;
	/** The date the publisher gave the file, when known. */
	registerDate: string | null;
};

export const MAX_REGISTER_ROWS = 300_000;

/** RFC 4180 CSV: quoted fields, doubled quotes and line breaks inside quotes. No other dialect is guessed. */
export function parseCsv(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = "";
	let quoted = false;
	const source = text.replace(/^﻿/, "");
	for (let index = 0; index < source.length; index++) {
		const char = source[index];
		if (quoted) {
			if (char === '"' && source[index + 1] === '"') {
				field += '"';
				index++;
			} else if (char === '"') quoted = false;
			else field += char;
		} else if (char === '"') quoted = true;
		else if (char === ",") {
			row.push(field);
			field = "";
		} else if (char === "\n" || char === "\r") {
			if (char === "\r" && source[index + 1] === "\n") index++;
			row.push(field);
			field = "";
			if (row.some((cell) => cell.trim() !== "")) rows.push(row);
			row = [];
		} else field += char;
	}
	row.push(field);
	if (row.some((cell) => cell.trim() !== "")) rows.push(row);
	return rows;
}

/**
 * Reads a published sponsor register by header name, never by column position: a publisher reordering columns must not
 * silently shift data. A file without an organisation column is refused outright.
 */
export function parseRegisterCsv(text: string): RegisterRow[] {
	const [header, ...body] = parseCsv(text);
	if (!header) throw new Error("The file is empty.");
	const find = (pattern: RegExp) => header.findIndex((cell) => pattern.test(cell.trim()));
	const organisation = find(/^(organisation|organization|sponsor|employer)( name)?$/i);
	if (organisation === -1) throw new Error("No organisation column was found in the header row.");
	const route = find(/^route$/i);
	const rating = find(/rating/i);
	if (body.length > MAX_REGISTER_ROWS) throw new Error(`The file has more than ${MAX_REGISTER_ROWS} rows.`);
	const seen = new Set<string>();
	const rows: RegisterRow[] = [];
	for (const cells of body) {
		const name = (cells[organisation] ?? "").trim().slice(0, 300);
		if (!name) continue;
		const entry = {
			organisation: name,
			route: route === -1 ? null : (cells[route] ?? "").trim().slice(0, 120) || null,
			rating: rating === -1 ? null : (cells[rating] ?? "").trim().slice(0, 120) || null,
		};
		const key = `${normalizeName(name)}|${entry.route ?? ""}|${entry.rating ?? ""}`;
		if (seen.has(key)) continue;
		seen.add(key);
		rows.push(entry);
	}
	return rows;
}

/**
 * Replaces one register's rows in a single transaction, so a failed import leaves the previous copy intact. Small
 * in-memory imports (tests, seed data); the operator's file import is `@reactive-resume/db/sponsor-register-import`.
 */
export async function importRegister(db: Pick<DbOrTx, "transaction">, meta: RegisterMeta, rows: RegisterRow[]) {
	if (!/^[A-Z]{2}$/.test(meta.market)) throw new Error("The market must be a two-letter country code.");
	if (meta.registerName === SAMPLE_REGISTER_NAME) throw new Error("That name is reserved for sample data.");
	if (!meta.sourceUrl.startsWith("https://")) throw new Error("The source link must be an https address.");
	if (rows.length === 0) throw new Error("Nothing to import: refusing to replace a register with an empty one.");
	const importBatchId = generateId();
	await db.transaction(async (tx) => {
		await tx
			.delete(tables.sponsorRegisterEntry)
			.where(
				and(
					eq(tables.sponsorRegisterEntry.market, meta.market),
					eq(tables.sponsorRegisterEntry.registerName, meta.registerName),
				),
			);
		for (let start = 0; start < rows.length; start += 1000) {
			await tx.insert(tables.sponsorRegisterEntry).values(
				rows.slice(start, start + 1000).map((row) => {
					const keys = sponsorNameKeys(row.organisation);
					return {
						market: meta.market,
						registerName: meta.registerName,
						organisation: row.organisation,
						organisationNorm: keys.norm,
						organisationTokenKey: keys.tokenKey,
						organisationCompactKey: keys.compactKey,
						route: row.route,
						rating: row.rating,
						sourceUrl: meta.sourceUrl,
						registerDate: meta.registerDate,
						importBatchId,
					};
				}),
			);
		}
	});
	return { imported: rows.length };
}
