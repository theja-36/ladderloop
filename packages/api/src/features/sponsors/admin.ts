import { ORPCError } from "@orpc/client";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { importSponsorRegister, SPONSOR_IMPORTERS } from "@reactive-resume/db/sponsor-register-import";
import { tableFileText } from "@reactive-resume/db/table-files";
import { MAX_REGISTER_UPLOAD_BYTES } from "@reactive-resume/schema/sponsors";
import { registerStatus } from "./lookup";

/**
 * Operator management of sponsor registers: see what each register holds, check a downloaded file (a dry run that
 * changes nothing), import it, and remove a register. LadderLoop fetches nothing here: the operator downloads the file
 * from the official page and uploads it. An import replaces the register in one transaction, so a refused or failed
 * import leaves the previous register as it was.
 */

const HOW_TO: Record<string, string> = {
	GB: "Download the Workers register as CSV from the gov.uk page and upload it.",
	US: "The Department of Labor LCA disclosure file is large: save it as CSV and use the command-line import if it is over the upload limit.",
	NL: "Save the IND public register (work) page as a web page (.html) and upload it.",
	IE: "Upload the 'Employment permits issued to companies' .xlsx as downloaded.",
};

export async function sponsorRegisterAdmin() {
	const held = await registerStatus();
	const imports = await db
		.select()
		.from(tables.sponsorRegisterImport)
		.orderBy(desc(tables.sponsorRegisterImport.importedAt))
		.limit(50);
	return {
		registers: Object.values(SPONSOR_IMPORTERS).map((importer) => {
			const row = held.find(
				(entry) => entry.country === importer.market && entry.registerName === importer.registerName,
			);
			return {
				market: importer.market,
				registerName: importer.registerName,
				sourceUrl: importer.defaultSourceUrl,
				howTo: HOW_TO[importer.market] ?? "Upload the file as published.",
				held: row
					? {
							lines: row.lines,
							organisations: row.organisations,
							registerDate: row.registerDate,
							importedAt: row.importedAt,
							sourceUrl: row.sourceUrl,
						}
					: null,
			};
		}),
		imports: imports.map((row) => ({
			id: row.id,
			market: row.market,
			registerName: row.registerName,
			fileName: row.fileName,
			registerDate: row.registerDate,
			rowsRead: row.rowsRead,
			imported: row.imported,
			rejected: row.rejected,
			skipped: row.skipped,
			duplicates: row.duplicates,
			replaced: row.replaced,
			importedByName: row.importedByName,
			importedAt: row.importedAt.toISOString(),
		})),
		maxUploadBytes: MAX_REGISTER_UPLOAD_BYTES,
	};
}

/**
 * Checks (dry run) or imports one uploaded register file. The importer for the market reads it by header names and
 * refuses a file that isn't that register, an empty one, or one with too many malformed rows.
 */
export async function importRegisterFile(
	operatorId: string,
	input: {
		market: string;
		file: File;
		sourceUrl?: string | undefined;
		registerDate?: string | undefined;
		dryRun: boolean;
	},
) {
	const importer = SPONSOR_IMPORTERS[input.market];
	if (!importer) throw new ORPCError("BAD_REQUEST", { message: `There is no importer for ${input.market} yet.` });
	const sourceUrl = input.sourceUrl?.trim() || importer.defaultSourceUrl;
	if (!sourceUrl.startsWith("https://"))
		throw new ORPCError("BAD_REQUEST", { message: "The source link must be an https address." });
	let text: string;
	try {
		text = tableFileText(input.file.name, new Uint8Array(await input.file.arrayBuffer()));
	} catch (error) {
		throw new ORPCError("BAD_REQUEST", { message: (error as Error).message });
	}
	let report: Awaited<ReturnType<typeof importSponsorRegister>>;
	try {
		report = await importSponsorRegister(
			db,
			importer,
			(async function* () {
				yield text;
			})(),
			{ sourceUrl, registerDate: input.registerDate ?? null, dryRun: input.dryRun },
		);
	} catch (error) {
		// The importer's messages describe the file (a missing column, too many malformed rows), never its contents.
		throw new ORPCError("BAD_REQUEST", { message: (error as Error).message });
	}
	if (!input.dryRun) {
		const [operator] = await db
			.select({ name: tables.user.name })
			.from(tables.user)
			.where(eq(tables.user.id, operatorId))
			.limit(1);
		await db.insert(tables.sponsorRegisterImport).values({
			market: report.market,
			registerName: report.registerName,
			batchId: report.batchId,
			fileName: input.file.name.slice(0, 200) || null,
			sourceUrl,
			registerDate: input.registerDate ?? null,
			rowsRead: report.rowsRead,
			imported: report.imported,
			rejected: report.rejected,
			skipped: report.skipped,
			duplicates: report.duplicates,
			replaced: report.replaced,
			importedBy: operatorId,
			importedByName: operator?.name.trim().slice(0, 120) || "Operator",
		});
	}
	const { batchId: _batch, ...rest } = report;
	return rest;
}

/** Removes a register's lines for a market. Matches against it stop at once; the import history stays. */
export async function removeRegister(market: string) {
	const importer = SPONSOR_IMPORTERS[market];
	if (!importer) throw new ORPCError("NOT_FOUND", { message: "That register isn't known." });
	const removed = await db
		.delete(tables.sponsorRegisterEntry)
		.where(
			and(
				eq(tables.sponsorRegisterEntry.market, importer.market),
				eq(tables.sponsorRegisterEntry.registerName, importer.registerName),
			),
		)
		.returning({ id: tables.sponsorRegisterEntry.id });
	if (!removed.length) throw new ORPCError("NOT_FOUND", { message: "That register holds nothing to remove." });
	return { removed: removed.length };
}
