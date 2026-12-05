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
	/** One data row, the reason it is malformed, or why a well-formed row is not part of the register (`skipped`). */
	readRow(
		cells: string[],
		columns: Record<string, number>,
		width: number,
	): SponsorLine | { rejected: string } | { skipped: string };
	/** More rows than the default limit, for registers that list every case (the US file has a row per application). */
	maxRows?: number;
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

/**
 * The US Department of Labor's LCA disclosure file (H-1B, H-1B1, E-3; Form ETA-9035), saved as CSV. Record layout:
 * dol.gov OFLC "LCA_Record_Layout_FY2026_Q4.pdf" (read 2026-12-04). One row per application; only certified ones are
 * kept, one line per employer, city and state, with the visa class. Read only: employer name, city, state, case status
 * and visa class. The file also holds contacts', agents' and preparers' names, emails and phones: never read or stored.
 *
 * A certified LCA shows an employer filed for H-1B (or H-1B1/E-3) workers that year. It is not a petition approval,
 * says nothing about a particular job, and is not a promise to sponsor anyone.
 */
export const usLcaImporter: SponsorImporter = {
	market: "US",
	registerName: "US DOL LCA disclosure (H-1B, H-1B1, E-3)",
	defaultSourceUrl: "https://www.dol.gov/agencies/eta/foreign-labor/performance",
	maxRows: 2_000_000,
	readHeader(cells) {
		const names = cells.map((value) => value.trim().toUpperCase());
		const at = (name: string) => names.indexOf(name);
		const required = ["EMPLOYER_NAME", "CASE_STATUS", "VISA_CLASS"];
		const missing = required.filter((name) => at(name) === -1);
		if (missing.length)
			throw new Error(
				`This does not look like the DOL LCA disclosure file: no ${missing.join(", ")} column in the first row. Save the .xlsx as CSV first.`,
			);
		return {
			organisation: at("EMPLOYER_NAME"),
			status: at("CASE_STATUS"),
			visa: at("VISA_CLASS"),
			city: at("EMPLOYER_CITY"),
			state: at("EMPLOYER_STATE"),
		};
	},
	readRow(cells, columns, width) {
		if (cells.length !== width) return { rejected: "column-count" };
		const organisation = (cells[columns.organisation ?? 0] ?? "").trim();
		if (!organisation) return { rejected: "missing-name" };
		if (organisation.length > MAX_NAME) return { rejected: "name-too-long" };
		const status = (cells[columns.status ?? 0] ?? "").trim().toLowerCase();
		// "Certified" and "Certified-Withdrawn" were certified; "Denied" and "Withdrawn" were not.
		if (!status.startsWith("certified")) return { skipped: "not-certified" };
		const visa = cell(cells, columns.visa, 40);
		if (!visa || !/^(H-1B|H-1B1|E-3)/i.test(visa)) return { skipped: "other-visa" };
		return {
			organisation,
			town: cell(cells, columns.city, 120),
			county: cell(cells, columns.state, 40),
			licenceType: "certified LCA",
			// The visa class sits where the UK register has its route, so it shows with every match.
			route: visa.replace(/\s+/g, " "),
			rating: null,
		};
	},
};

/**
 * The Netherlands: the IND "Public register Work" of recognised sponsors (work and highly skilled migrant), published
 * as a web-page table with "Organisation" and "KVK (Chamber of Commerce) number" (ind.nl, read 2026-12-04; updated
 * monthly; reuse allowed with the source named). Save the page (or copy the table to CSV) and import it.
 */
export const nlWorkImporter: SponsorImporter = {
	market: "NL",
	registerName: "IND public register of recognised sponsors: Work",
	defaultSourceUrl: "https://ind.nl/en/public-register-recognised-sponsors/public-register-work",
	readHeader(cells) {
		const names = cells.map((value) => value.trim().toLowerCase());
		const organisation = names.findIndex((value) => value === "organisation" || value === "organisatie");
		if (organisation === -1)
			throw new Error('This does not look like the IND public register: no "Organisation" column in the first row.');
		return { organisation, kvk: names.findIndex((value) => value.startsWith("kvk")) };
	},
	readRow(cells, columns) {
		const organisation = (cells[columns.organisation ?? 0] ?? "").trim();
		if (!organisation) return { rejected: "missing-name" };
		if (organisation.length > MAX_NAME) return { rejected: "name-too-long" };
		return {
			organisation,
			town: null,
			county: null,
			licenceType: "Recognised sponsor",
			route: "work and highly skilled migrant",
			rating: null,
		};
	},
};

/**
 * Ireland: the Department of Enterprise's "Employment permits issued to companies" list for one year (an .xlsx with
 * "Employer Name", a column per month and "Total"; enterprise.gov.ie, read 2026-12-04; reuse under the PSI licence).
 * It shows employers that received permits that year, not a licence and not a promise about any job.
 */
export const ieEmploymentPermitsImporter: SponsorImporter = {
	market: "IE",
	registerName: "Employment permits issued to companies (Ireland)",
	defaultSourceUrl: "https://enterprise.gov.ie/en/what-we-do/workplace-and-skills/employment-permits/statistics/",
	readHeader(cells) {
		const names = cells.map((value) => value.trim().toLowerCase());
		const organisation = names.indexOf("employer name");
		if (organisation === -1)
			throw new Error(
				'This does not look like the Irish employment permits list: no "Employer Name" column in the first row.',
			);
		return { organisation, total: names.indexOf("total") };
	},
	readRow(cells, columns) {
		const organisation = (cells[columns.organisation ?? 0] ?? "").trim();
		if (!organisation) return { rejected: "missing-name" };
		// The sheet ends with a "Total" row across all employers.
		if (organisation.toLowerCase() === "total") return { skipped: "total-row" };
		if (organisation.length > MAX_NAME) return { rejected: "name-too-long" };
		const total = Number((cells[columns.total ?? -1] ?? "").trim());
		return {
			organisation,
			town: null,
			county: null,
			licenceType: "employment permits",
			// The count sits where the UK register has its route, so it shows with every match.
			route: Number.isInteger(total) && total > 0 ? String(total) : null,
			rating: null,
		};
	},
};

/** Add a country's importer here. Matching and lookups work for any market without further change. */
export const SPONSOR_IMPORTERS: Record<string, SponsorImporter> = {
	GB: gbWorkersImporter,
	US: usLcaImporter,
	NL: nlWorkImporter,
	IE: ieEmploymentPermitsImporter,
};

export type SponsorImportMeta = {
	sourceUrl?: string;
	registerDate?: string | null;
	maxRows?: number;
	/** Read and check the whole file, then roll back: the report says what an import would do, and nothing changes. */
	dryRun?: boolean;
};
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
	/** Well-formed rows that are not part of the register (a denied US application), by reason. */
	skipped: number;
	skippedByReason: Record<string, number>;
	/** Lines of the previous batch that this import replaced (or, in a dry run, would replace). */
	replaced: number;
	/** The first few organisation names read, as published, so an operator can see the right file was chosen. */
	sample: string[];
	dryRun: boolean;
};

/** Thrown inside the transaction to roll a dry run back; never escapes `importSponsorRegister`. */
class DryRunRollback extends Error {}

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
	const maxRows = meta.maxRows ?? importer.maxRows ?? MAX_SPONSOR_ROWS;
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
		skipped: 0,
		skippedByReason: {},
		replaced: 0,
		sample: [],
		dryRun: Boolean(meta.dryRun),
	};

	try {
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
				if ("skipped" in parsed) {
					report.skipped++;
					report.skippedByReason[parsed.skipped] = (report.skippedByReason[parsed.skipped] ?? 0) + 1;
					return;
				}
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
				if (report.sample.length < 5 && !report.sample.includes(parsed.organisation))
					report.sample.push(parsed.organisation);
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

			if (report.imported === 0)
				throw new Error("Nothing to import: refusing to replace a register with an empty one.");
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
			if (meta.dryRun) throw new DryRunRollback();
		});
	} catch (error) {
		if (!(error instanceof DryRunRollback)) throw error;
	}
	return report;
}
