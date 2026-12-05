import z from "zod";

/** Sponsor registers: evidence that an organisation holds a licence, never that a role can be sponsored. */

export const sponsorRuleSchema = z.enum(["exact", "token-set", "compact"]);
export type SponsorRule = z.infer<typeof sponsorRuleSchema>;

export const sponsorEntrySchema = z.strictObject({
	organisation: z.string(),
	town: z.string().nullable(),
	county: z.string().nullable(),
	route: z.string().nullable(),
	/** The grade as published, e.g. "A", when the register gives one. */
	rating: z.string().nullable(),
});

export const sponsorLookupInputSchema = z.strictObject({
	company: z.string().trim().min(1).max(300),
	/** ISO country of the register to search. Defaults to GB, the only register imported so far. */
	country: z
		.string()
		.regex(/^[A-Z]{2}$/)
		.default("GB"),
});

export const sponsorLookupResultSchema = z.strictObject({
	country: z.string(),
	/** False when no register is imported for the country: then nothing can be said either way. */
	registerAvailable: z.boolean(),
	registerName: z.string().nullable(),
	registerDate: z.string().nullable(),
	sourceUrl: z.string().nullable(),
	/** `exact` and `token-set` count as listed; `compact` is shown as a name to check. Null: not found. */
	rule: sponsorRuleSchema.nullable(),
	listed: z.boolean(),
	/** The matched organisation's lines (one per route); empty when not listed. */
	entries: z.array(sponsorEntrySchema),
	/** The wording to show a person. Says where the fact comes from and what it does not mean. */
	statement: z.string(),
});
export type SponsorLookupResult = z.infer<typeof sponsorLookupResultSchema>;

export const sponsorRegisterStatusSchema = z.array(
	z.strictObject({
		country: z.string(),
		registerName: z.string(),
		registerDate: z.string().nullable(),
		sourceUrl: z.string(),
		organisations: z.number().int(),
		lines: z.number().int(),
		importedAt: z.string(),
	}),
);

/** The operator's sponsor-register screen: every register LadderLoop can import, what it holds, and the imports. */
export const sponsorRegisterAdminSchema = z.strictObject({
	registers: z.array(
		z.strictObject({
			market: z.string(),
			registerName: z.string(),
			/** The official page to download the file from. */
			sourceUrl: z.string(),
			/** Which file types the screen accepts for it, and how to get the file, in a line. */
			howTo: z.string(),
			held: z
				.strictObject({
					lines: z.number().int(),
					organisations: z.number().int(),
					registerDate: z.string().nullable(),
					importedAt: z.string(),
					sourceUrl: z.string(),
				})
				.nullable(),
		}),
	),
	imports: z.array(
		z.strictObject({
			id: z.string(),
			market: z.string(),
			registerName: z.string(),
			fileName: z.string().nullable(),
			registerDate: z.string().nullable(),
			rowsRead: z.number().int(),
			imported: z.number().int(),
			rejected: z.number().int(),
			skipped: z.number().int(),
			duplicates: z.number().int(),
			replaced: z.number().int(),
			importedByName: z.string(),
			importedAt: z.string(),
		}),
	),
	/** Larger files go through the command-line import (pnpm db:import-sponsors). */
	maxUploadBytes: z.number().int(),
});
export type SponsorRegisterAdmin = z.infer<typeof sponsorRegisterAdminSchema>;

export const MAX_REGISTER_UPLOAD_BYTES = 60 * 1024 * 1024;

export const sponsorRegisterImportInputSchema = z.object({
	market: z.string().regex(/^[A-Z]{2}$/),
	file: z.file().max(MAX_REGISTER_UPLOAD_BYTES),
	/** Where the file was downloaded; the register's official page when empty. https only. */
	sourceUrl: z.string().trim().max(500).optional(),
	registerDate: z.iso.date().optional(),
	/** Check the file and report what an import would do, changing nothing. */
	dryRun: z.boolean().default(true),
});

export const sponsorRegisterImportReportSchema = z.strictObject({
	market: z.string(),
	registerName: z.string(),
	dryRun: z.boolean(),
	rowsRead: z.number().int(),
	imported: z.number().int(),
	duplicates: z.number().int(),
	rejected: z.number().int(),
	rejectedByReason: z.record(z.string(), z.number().int()),
	rejectedLines: z.array(z.strictObject({ row: z.number().int(), reason: z.string() })),
	skipped: z.number().int(),
	skippedByReason: z.record(z.string(), z.number().int()),
	replaced: z.number().int(),
	sample: z.array(z.string()),
});
