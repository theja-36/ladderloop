import z from "zod";
import { countryCodeSchema } from "@reactive-resume/utils/region";

/**
 * What a saved job or internship says about itself, beyond company and role. Every field is optional because most
 * postings leave something out, and "unknown" is stored as null: nothing here is ever guessed from the text, the
 * user's residence or the time zone (docs/decisions.md D-009).
 */

export const OPPORTUNITY_KINDS = ["job", "internship"] as const;
export const opportunityKindSchema = z.enum(OPPORTUNITY_KINDS);
export type OpportunityKind = z.infer<typeof opportunityKindSchema>;

export const WORK_ARRANGEMENTS = ["onsite", "hybrid", "remote"] as const;
export const workArrangementSchema = z.enum(WORK_ARRANGEMENTS);
export type WorkArrangement = z.infer<typeof workArrangementSchema>;

/** Internships are a kind, not an employment type, so the two never disagree. */
export const EMPLOYMENT_TYPES = ["full-time", "part-time", "contract", "temporary", "apprenticeship", "other"] as const;
export const employmentTypeSchema = z.enum(EMPLOYMENT_TYPES);
export type EmploymentType = z.infer<typeof employmentTypeSchema>;

export const SALARY_PERIODS = ["hour", "day", "week", "month", "year"] as const;
export const salaryPeriodSchema = z.enum(SALARY_PERIODS);
export type SalaryPeriod = z.infer<typeof salaryPeriodSchema>;

export const targetCountrySchema = countryCodeSchema;

const isCurrency = (code: string) => {
	try {
		return Intl.supportedValuesOf("currency").includes(code);
	} catch {
		return /^[A-Z]{3}$/.test(code);
	}
};

/** A calendar date as the posting states it (no time or zone), YYYY-MM-DD. */
export const deadlineSchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date as YYYY-MM-DD.")
	.refine((value) => {
		const date = new Date(`${value}T00:00:00Z`);
		return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
	}, "That date does not exist.");

/**
 * Pay as stated. An amount without its currency or period is ambiguous, so an amount requires both, and a currency or
 * period without an amount is kept out. Currencies are never converted or assumed from a country.
 */
export const salaryDetailSchema = z
	.strictObject({
		min: z.number().nonnegative().max(1_000_000_000).nullable().default(null),
		max: z.number().nonnegative().max(1_000_000_000).nullable().default(null),
		currency: z
			.string()
			.regex(/^[A-Z]{3}$/, "Use a three-letter currency code such as EUR.")
			.refine(isCurrency, "Unknown currency code.")
			.nullable()
			.default(null),
		period: salaryPeriodSchema.nullable().default(null),
	})
	.superRefine((value, ctx) => {
		const hasAmount = value.min !== null || value.max !== null;
		if (hasAmount && !value.currency)
			ctx.addIssue({ code: "custom", path: ["currency"], message: "Choose the currency the pay is stated in." });
		if (hasAmount && !value.period)
			ctx.addIssue({ code: "custom", path: ["period"], message: "Choose whether the pay is per hour, month, year…" });
		if (!hasAmount && (value.currency || value.period))
			ctx.addIssue({ code: "custom", path: ["min"], message: "Enter an amount, or clear the currency and period." });
		if (value.min !== null && value.max !== null && value.min > value.max)
			ctx.addIssue({ code: "custom", path: ["max"], message: "The maximum can't be below the minimum." });
	});
export type SalaryDetail = z.infer<typeof salaryDetailSchema>;

/**
 * How the record came to be, written by the server when it is created and never editable by a client. `originalText`
 * is exactly what the user pasted, kept even when the description is later corrected; `urlStatus` says only whether a
 * link was saved and never that it was opened, imported or verified.
 */
export const intakeSchema = z.strictObject({
	version: z.literal(1),
	method: z.enum(["pasted", "typed", "imported"]),
	/** Job-source registry ID (`packages/schema/src/job-sources.ts`). Manual entry is its own source. */
	sourceId: z.string().min(1).max(64),
	originalText: z.string().max(20_000).nullable(),
	originalTruncated: z.boolean(),
	capturedAt: z.iso.datetime({ offset: true }),
	urlStatus: z.enum(["none", "saved-not-fetched", "fetched"]),
	/** Set when autopilot prepared the application rather than the person (docs/decisions.md D-082). */
	origin: z.literal("autopilot").optional(),
});
export type Intake = z.infer<typeof intakeSchema>;

export function newIntake(input: {
	description: string | null | undefined;
	sourceUrl: string | null | undefined;
	fetched?: boolean;
	imported?: boolean;
	at?: Date;
}): Intake {
	const text = input.description?.trim() ? input.description : null;
	return {
		version: 1,
		method: input.imported ? "imported" : text ? "pasted" : "typed",
		sourceId: "manual",
		originalText: text?.slice(0, 20_000) ?? null,
		originalTruncated: (text?.length ?? 0) > 20_000,
		capturedAt: (input.at ?? new Date()).toISOString(),
		urlStatus: input.sourceUrl ? (input.fetched ? "fetched" : "saved-not-fetched") : "none",
	};
}

/** Words that mark a posting as an internship, used only to suggest the kind; the user always confirms it. */
const INTERNSHIP_WORDS =
	/\b(intern(ship)?s?|co-?op|werkstudent|praktikum|praktikant(in)?|stage(?:iaire)?|stagiaire|prácticas|becario|tirocinio|stagio?)\b/i;

export function suggestKind(text: string): OpportunityKind | null {
	return INTERNSHIP_WORDS.test(text) ? "internship" : null;
}

// ---- Likely duplicates -------------------------------------------------------------------------------------------

const normalize = (value: string | null | undefined) =>
	(value ?? "")
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/\b(inc|llc|ltd|gmbh|plc|corp|co|sa|bv|ag)\b\.?/g, " ")
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();

const tokens = (value: string | null | undefined) => new Set(normalize(value).split(" ").filter(Boolean));

function jaccard(a: Set<string>, b: Set<string>) {
	if (!a.size || !b.size) return 0;
	let shared = 0;
	for (const token of a) if (b.has(token)) shared += 1;
	return shared / (a.size + b.size - shared);
}

export type DuplicateCandidate = {
	id: string;
	company: string;
	role: string;
	location?: string | null | undefined;
	targetCountry?: string | null | undefined;
	sourceUrl?: string | null | undefined;
	status?: string | undefined;
};

export type DuplicateReason = "same-link" | "same-company-and-role" | "similar-role-same-company";

export type DuplicateMatch = { id: string; reason: DuplicateReason; candidate: DuplicateCandidate };

/**
 * Advisory only: it names records that look like the same posting and why. It never blocks a save (except an identical
 * link, which `assertUntrackedPosting` already refuses), and a reposting or a second location is the user's call.
 */
export function likelyDuplicates(
	posting: Pick<DuplicateCandidate, "company" | "role" | "location" | "targetCountry"> & {
		canonicalUrl?: string | null | undefined;
	},
	existing: readonly (DuplicateCandidate & { canonicalUrl?: string | null | undefined })[],
): DuplicateMatch[] {
	const company = normalize(posting.company);
	const role = tokens(posting.role);
	const matches: DuplicateMatch[] = [];
	for (const candidate of existing) {
		let reason: DuplicateReason | null = null;
		if (posting.canonicalUrl && candidate.canonicalUrl === posting.canonicalUrl) reason = "same-link";
		else if (company && normalize(candidate.company) === company) {
			const sameCountry =
				!posting.targetCountry || !candidate.targetCountry || posting.targetCountry === candidate.targetCountry;
			const similarity = jaccard(role, tokens(candidate.role));
			if (sameCountry && similarity === 1) reason = "same-company-and-role";
			else if (sameCountry && similarity >= 0.6) reason = "similar-role-same-company";
		}
		if (reason) matches.push({ id: candidate.id, reason, candidate });
	}
	const order: Record<DuplicateReason, number> = {
		"same-link": 0,
		"same-company-and-role": 1,
		"similar-role-same-company": 2,
	};
	return matches.sort((a, b) => order[a.reason] - order[b.reason]).slice(0, 5);
}
