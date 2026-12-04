import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { parseArgs } from "node:util";

/**
 * Imports a sponsor register the owner already downloaded, from a local CSV file. It never fetches anything.
 *
 *   pnpm db:import-sponsors <file.csv> [--country GB] [--url https://...] [--date 2026-12-01]
 *
 * The UK file is the Home Office "Register of licensed sponsors: workers" (columns Organisation Name, Town/City,
 * County, Type & Rating, Route). The US file is the Department of Labor's LCA disclosure data (--country US): download
 * the .xlsx from the OFLC performance data page and save it as CSV first (for example in a spreadsheet program, or
 * `soffice --headless --convert-to csv file.xlsx`). Only certified H-1B, H-1B1 and E-3 rows are kept, and only the
 * employer's name, city and state are read. See docs/external-dependencies.md. The import replaces the previous batch of the
 * same register as one transaction, reads the file as a stream, and prints counts.
 */
const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		country: { type: "string", default: "GB" },
		url: { type: "string" },
		date: { type: "string" },
	},
});

const fail = (message: string): never => {
	console.error(message);
	process.exit(2);
};

const [file] = positionals;
if (!file) fail("Usage: pnpm db:import-sponsors <file.csv> [--country GB] [--url https://...] [--date YYYY-MM-DD]");
const country = (values.country ?? "GB").toUpperCase();

// pnpm runs scripts from the package folder; a relative path means relative to where the person typed the command.
const path = isAbsolute(file as string)
	? (file as string)
	: resolve(process.env.INIT_CWD ?? process.cwd(), file as string);
if (
	!(await stat(path).then(
		(entry) => entry.isFile(),
		() => false,
	))
)
	fail(`No such file: ${path}`);

const { SPONSOR_IMPORTERS, importSponsorRegister } = await import("../src/sponsor-register-import");
const importer = SPONSOR_IMPORTERS[country];
if (!importer) fail(`No importer for ${country} yet. Available: ${Object.keys(SPONSOR_IMPORTERS).join(", ")}.`);
const { db } = await import("../src/client");

try {
	const report = await importSponsorRegister(
		db,
		importer as NonNullable<typeof importer>,
		createReadStream(path, { encoding: "utf8" }),
		{ ...(values.url ? { sourceUrl: values.url } : {}), registerDate: values.date ?? null },
	);
	console.log(
		[
			`Register: ${report.registerName} (${report.market})`,
			`Batch:    ${report.batchId}`,
			`Rows read:        ${report.rowsRead}`,
			`Imported:         ${report.imported}`,
			`Duplicates:       ${report.duplicates}`,
			`Skipped:          ${report.skipped}${report.skipped ? ` ${JSON.stringify(report.skippedByReason)}` : ""}`,
			`Rejected:         ${report.rejected}${report.rejected ? ` ${JSON.stringify(report.rejectedByReason)}` : ""}`,
			`Replaced (old):   ${report.replaced}`,
			...report.rejectedLines.map((entry) => `  record ${entry.row}: ${entry.reason}`),
		].join("\n"),
	);
	process.exit(0);
} catch (error) {
	console.error(error instanceof Error ? error.message : "The import failed.");
	process.exit(1);
}
