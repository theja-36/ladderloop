import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { importRegister, parseRegisterCsv } from "@reactive-resume/api/features/listings/register-import";

/**
 * Imports a sponsor register the operator has already downloaded, from a local CSV file. It never fetches anything:
 * whether a register may be used is the owner's decision (docs/product-v2/owner-actions.md, O-6).
 *
 *   pnpm --filter server register:import --file uk.csv --market GB \
 *     --name "UK Register of Licensed Sponsors: Workers" --url https://www.gov.uk/... --date 2026-11-01
 */
const { values } = parseArgs({
	options: {
		file: { type: "string" },
		market: { type: "string" },
		name: { type: "string" },
		url: { type: "string" },
		date: { type: "string" },
	},
});

if (!values.file || !values.market || !values.name || !values.url) {
	console.error(
		"Usage: register:import --file <csv> --market <XX> --name <register name> --url <https source> [--date YYYY-MM-DD]",
	);
	process.exit(2);
}
if (values.date && !/^\d{4}-\d{2}-\d{2}$/.test(values.date)) {
	console.error("--date must look like 2026-11-01.");
	process.exit(2);
}

const { db } = await import("@reactive-resume/db/client");
const rows = parseRegisterCsv(await readFile(values.file, "utf8"));
const result = await importRegister(
	db,
	{
		market: values.market.toUpperCase(),
		registerName: values.name,
		sourceUrl: values.url,
		registerDate: values.date ?? null,
	},
	rows,
);
console.log(`Imported ${result.imported} organisations for ${values.market.toUpperCase()}.`);
process.exit(0);
