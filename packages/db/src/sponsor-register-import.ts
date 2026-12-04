import type { DbOrTx } from "./client";
import { and, eq, isNull, ne, or } from "drizzle-orm";
import { CsvStream } from "@reactive-resume/utils/csv-stream";
import { sponsorNameKeys } from "@reactive-resume/utils/sponsor-name";
import { generateId } from "@reactive-resume/utils/string";
import { sponsorRegisterEntry } from "./schema/listings";

/**
 * Sponsor register import. One importer per country keeps a second register (US DOL H-1B/LCA disclosure data,
 * Canada LMIA list, Australia accredited sponsors) a matter of adding an entry to `SPONSOR_IMPORTERS`: it names the
 * columns of that country's file and how to read a row; streaming, batches, validation and counts are shared.
 *
 * It reads a file the operator downloaded and fetches nothing. A batch replaces the previous batch of the same
 * country and register in one transaction, so a failed or rejected import leaves the old data untouched and a repeat
 * import of the same file leaves the same rows.
 */

export type SponsorLine = {
	organisation: string;
	town: string | null;
	county: string | null;
	licenceType: string | null;
	route: string | null;
	rating: string | null;
};

export type SponsorImporter = {
	/** ISO country of the register. */
	market: string;
	registerName: string;
	/** Where the owner gets the file, shown with every match as the evidence link. */
	defaultSourceUrl: string;
	/** Reads the header row into column positions, or throws when this is not that register's file. */
	readHeader(cells: string[]): Record<string, number>;
	/** One data row, or the reason it is malformed. */
	readRow(cells: string[], columns: Record<string, number>, width: number): SponsorLine | { rejected: string };
};

const MAX_NAME = 300;
const cell = (cells: string[], index: number | undefined, max: number) =>
	index === undefined || index < 0 ? null : (cells[index] ?? "").trim().slice(0, max) || null;

/** "Worker (A rating)" becomes type "Worker" and rating "A". Anything else is kept as the type, with no rating. */
export function splitTypeAndRating(value: string | null): { licenceType: string | null; rating: string | null } {
	if (!value) return { licenceType: null, rating: null };
	const match = /^(.*?)\s*\(\s*([A-Za-z][A-Za-z+-]*)\s*(?:rating)?\s*\)\s*$/i.exec(value);
	if (!match) return { licenceType: value, rating: null };
	return { licenceType: match[1]?.trim() || null, rating: match[2]?.toUpperCase() ?? null };
}

/** The UK Home Office "Register of Licensed Sponsors: Workers" CSV. */
export const gbWorkersImporter: SponsorImporter = {
	market: "GB",
	registerName: "UK Register of Licensed Sponsors: Workers",
	defaultSourceUrl: "https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers",
	readHeader(cells) {
		const find = (pattern: RegExp) => cells.findIndex((value) => pattern.test(value.trim()));
		const organisation = find(/^organi[sz]ation( name)?$/i);
		if (organisation === -1)
			throw new Error(
				'This does not look like the UK register of licensed sponsors: no "Organisation Name" column in the first row.',
			);
		return {
			organisation,
			town: find(/^town(\s*\/\s*city)?$/i),
			county: find(/^county$/i),
			typeAndRating: find(/^type\s*&\s*rating$/i),
			route: find(/^route$/i),
		};
	},
	readRow(cells, columns, width) {
		if (cells.length !== width) return { rejected: "column-count" };
		const organisation = (cells[columns.organisation ?? 0] ?? "").trim();
		if (!organisation) return { rejected: "missing-name" };
		if (organisation.length > MAX_NAME) return { rejected: "name-too-long" };
		const { licenceType, rating } = splitTypeAndRating(cell(cells, columns.typeAndRating, 120));
		return {
			organisation,
			town: cell(cells, columns.town, 120),
			county: cell(cells, columns.county, 120),
			licenceType,
			route: cell(cells, columns.route, 120),
			rating,
		};
	},
};

/** Add a country's importer here. Matching and lookups work for any market without further change. */
export const SPONSOR_IMPORTERS: Record<string, SponsorImporter> = { GB: gbWorkersImporter };

export type SponsorImportMeta = { sourceUrl?: string; registerDate?: string | null; maxRows?: number };
export type SponsorImportReport = {
	market: string;
	registerName: string;
	batchId: string;
	rowsRead: number;
	imported: number;
	duplicates: number;
	rejected: number;
	/** Rejected rows by reason, and the first few by record number (the header is 1; never the row's content). */
	rejectedByReason: Record<string, number>;
	rejectedLines: { row: number; reason: string }[];
	/** Lines of the previous batch that this import replaced. */
	replaced: number;
};

export const MAX_SPONSOR_ROWS = 500_000;
const CHUNK = 1000;

/**
 * Reads the register from a stream of text. Fails, changing nothing, when there is no usable row or when more than
 * 5% of rows (and more than 25) are malformed: that is a different file or a broken export, not a few bad lines.
 */
export async function importSponsorRegister(
	db: Pick<DbOrTx, "transaction">,
	importer: SponsorImporter,
	text: AsyncIterable<string | Uint8Array>,
	meta: SponsorImportMeta = {},
): Promise<SponsorImportReport> {
	const sourceUrl = meta.sourceUrl ?? importer.defaultSourceUrl;
	if (!sourceUrl.startsWith("https://")) throw new Error("The source link must be an https address.");
	if (meta.registerDate && !/^\d{4}-\d{2}-\d{2}$/.test(meta.registerDate))
		throw new Error("The register date must look like 2026-11-01.");
	const maxRows = meta.maxRows ?? MAX_SPONSOR_ROWS;
	const batchId = generateId();
	const report: SponsorImportReport = {
		market: importer.market,
		registerName: importer.registerName,
		batchId,
		rowsRead: 0,
		imported: 0,
		duplicates: 0,
		rejected: 0,
		rejectedByReason: {},
		rejectedLines: [],
		replaced: 0,
	};

	await db.transaction(async (tx) => {
		const decoder = new TextDecoder();
		const csv = new CsvStream();
		const seen = new Set<string>();
		let columns: Record<string, number> | null = null;
		let width = 0;
		let line = 0;
		let buffer: (typeof sponsorRegisterEntry.$inferInsert)[] = [];

		const flush = async () => {
			if (buffer.length === 0) return;
			const rows = buffer;
			buffer = [];
			await tx.insert(sponsorRegisterEntry).values(rows);
		};
		const handle = async (cells: string[]) => {
			line++;
			if (!columns) {
				columns = importer.readHeader(cells);
				width = cells.length;
				return;
			}
			report.rowsRead++;
			if (report.rowsRead > maxRows) throw new Error(`The file has more than ${maxRows} rows.`);
			const parsed = importer.readRow(cells, columns, width);
			if ("rejected" in parsed) {
				report.rejected++;
				report.rejectedByReason[parsed.rejected] = (report.rejectedByReason[parsed.rejected] ?? 0) + 1;
				if (report.rejectedLines.length < 10) report.rejectedLines.push({ row: line, reason: parsed.rejected });
				return;
			}
			const keys = sponsorNameKeys(parsed.organisation);
			if (!keys.norm) {
				report.rejected++;
				report.rejectedByReason["unusable-name"] = (report.rejectedByReason["unusable-name"] ?? 0) + 1;
				if (report.rejectedLines.length < 10) report.rejectedLines.push({ row: line, reason: "unusable-name" });
				return;
			}
			const key = [keys.norm, parsed.route, parsed.town, parsed.rating, parsed.licenceType].join("|").toLowerCase();
			if (seen.has(key)) {
				report.duplicates++;
				return;
			}
			seen.add(key);
			buffer.push({
				market: importer.market,
				registerName: importer.registerName,
				organisation: parsed.organisation,
				organisationNorm: keys.norm,
				organisationTokenKey: keys.tokenKey,
				organisationCompactKey: keys.compactKey,
				town: parsed.town,
				county: parsed.county,
				licenceType: parsed.licenceType,
				route: parsed.route,
				rating: parsed.rating,
				sourceUrl,
				registerDate: meta.registerDate ?? null,
				importBatchId: batchId,
			});
			report.imported++;
			if (buffer.length >= CHUNK) await flush();
		};

		for await (const chunk of text) {
			const piece = typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
			for (const record of csv.push(piece)) await handle(record);
		}
		for (const record of csv.push(decoder.decode())) await handle(record);
		for (const record of csv.finish()) await handle(record);
		if (!columns) throw new Error("The file is empty.");
		await flush();

		if (report.imported === 0) throw new Error("Nothing to import: refusing to replace a register with an empty one.");
		if (report.rejected > 25 && report.rejected > report.rowsRead * 0.05)
			throw new Error(
				`Refusing the import: ${report.rejected} of ${report.rowsRead} rows are malformed (${JSON.stringify(report.rejectedByReason)}).`,
			);

		// The new batch is complete: drop what the previous batch of this register held. Same transaction.
		const old = await tx
			.delete(sponsorRegisterEntry)
			.where(
				and(
					eq(sponsorRegisterEntry.market, importer.market),
					eq(sponsorRegisterEntry.registerName, importer.registerName),
					or(isNull(sponsorRegisterEntry.importBatchId), ne(sponsorRegisterEntry.importBatchId, batchId)),
				),
			)
			.returning({ id: sponsorRegisterEntry.id });
		report.replaced = old.length;
	});
	return report;
}
