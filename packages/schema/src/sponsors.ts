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
