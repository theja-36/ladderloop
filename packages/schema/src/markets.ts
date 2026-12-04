import z from "zod";
import { countryCodeSchema } from "@reactive-resume/utils/region";

/**
 * The job-search markets lol prepares for, one entry per country. Europe is never one market: each European country
 * is listed on its own. An entry holds defaults a user can override (formatting, currency, wording), never facts about
 * a user, and never a claim of job coverage (docs/region-support.md).
 */

/**
 * Job sources whose integration has been verified end to end, by source ID. Empty until the first permitted source
 * passes its review and tests (docs/integration-policy.md). A market may only list sources from here, so no country
 * can look covered by a source that hasn't been verified.
 */
export const VERIFIED_JOB_SOURCES: readonly string[] = [];

export const marketStatusSchema = z.enum(["planned", "beta", "launched"]);

export const marketSchema = z.strictObject({
	/** ISO 3166-1 alpha-2. */
	country: countryCodeSchema,
	/** Rollout state of the market, not of the interface translation. */
	status: marketStatusSchema,
	/**
	 * Default BCP 47 locale for dates, numbers and currency in this market. It is not the interface language, which the
	 * user picks separately and which may not be translated for this market.
	 */
	formattingLocale: z.string().regex(/^[a-z]{2}-[A-Z]{2}$/),
	/** Default ISO 4217 currency for salaries in this market. Offers and jobs keep the currency they were stated in. */
	salaryCurrency: z.string().regex(/^[A-Z]{3}$/),
	/** How salaries are usually stated here; a job's own period always wins. */
	salaryPeriod: z.enum(["hour", "month", "year"]),
	/** What the application document is usually called; the user can choose either. */
	documentTerm: z.enum(["resume", "cv"]),
	/** Words postings in this market use for internships and early-career programmes, for filters. */
	internshipTerms: z.array(z.string().min(1)).min(1),
	/** Verified job sources for this country (IDs from VERIFIED_JOB_SOURCES). Empty means no verified coverage. */
	jobSources: z.array(z.string().min(1)),
	/** LadderLoop's focus (owner, 2026-12-04): the UK and Europe come first in every list; the rest stay available. */
	focus: z.boolean().default(false),
});

export type Market = z.infer<typeof marketSchema>;

const FOCUS = new Set([
	"GB",
	"IE",
	"DE",
	"FR",
	"NL",
	"ES",
	"IT",
	"SE",
	"CH",
	"BE",
	"AT",
	"DK",
	"FI",
	"NO",
	"PL",
	"PT",
	"LU",
]);

const market = (entry: Omit<Market, "focus">): Market =>
	marketSchema.parse({ ...entry, focus: FOCUS.has(entry.country) });

export const MARKETS: readonly Market[] = [
	market({
		country: "US",
		status: "planned",
		formattingLocale: "en-US",
		salaryCurrency: "USD",
		salaryPeriod: "year",
		documentTerm: "resume",
		internshipTerms: ["internship", "co-op"],
		jobSources: [],
	}),
	market({
		country: "GB",
		status: "planned",
		formattingLocale: "en-GB",
		salaryCurrency: "GBP",
		salaryPeriod: "year",
		documentTerm: "cv",
		internshipTerms: ["internship", "placement", "graduate scheme"],
		jobSources: [],
	}),
	market({
		country: "IN",
		status: "planned",
		formattingLocale: "en-IN",
		salaryCurrency: "INR",
		salaryPeriod: "year",
		documentTerm: "resume",
		internshipTerms: ["internship", "fresher"],
		jobSources: [],
	}),
	market({
		country: "AU",
		status: "planned",
		formattingLocale: "en-AU",
		salaryCurrency: "AUD",
		salaryPeriod: "year",
		documentTerm: "resume",
		internshipTerms: ["internship", "graduate program"],
		jobSources: [],
	}),
	market({
		country: "DE",
		status: "planned",
		formattingLocale: "de-DE",
		salaryCurrency: "EUR",
		salaryPeriod: "year",
		documentTerm: "cv",
		internshipTerms: ["Praktikum", "Werkstudent", "Traineeprogramm"],
		jobSources: [],
	}),
	market({
		country: "FR",
		status: "planned",
		formattingLocale: "fr-FR",
		salaryCurrency: "EUR",
		salaryPeriod: "year",
		documentTerm: "cv",
		internshipTerms: ["stage", "alternance"],
		jobSources: [],
	}),
	market({
		country: "NL",
		status: "planned",
		formattingLocale: "nl-NL",
		salaryCurrency: "EUR",
		salaryPeriod: "month",
		documentTerm: "cv",
		internshipTerms: ["stage", "internship", "traineeship"],
		jobSources: [],
	}),
	market({
		country: "IE",
		status: "planned",
		formattingLocale: "en-IE",
		salaryCurrency: "EUR",
		salaryPeriod: "year",
		documentTerm: "cv",
		internshipTerms: ["internship", "graduate programme"],
		jobSources: [],
	}),
	market({
		country: "ES",
		status: "planned",
		formattingLocale: "es-ES",
		salaryCurrency: "EUR",
		salaryPeriod: "year",
		documentTerm: "cv",
		internshipTerms: ["prácticas", "beca"],
		jobSources: [],
	}),
	market({
		country: "CA",
		status: "planned",
		formattingLocale: "en-CA",
		salaryCurrency: "CAD",
		salaryPeriod: "year",
		documentTerm: "resume",
		internshipTerms: ["internship", "co-op"],
		jobSources: [],
	}),
	market({
		country: "IT",
		status: "planned",
		formattingLocale: "it-IT",
		salaryCurrency: "EUR",
		salaryPeriod: "year",
		documentTerm: "cv",
		internshipTerms: ["stage", "tirocinio"],
		jobSources: [],
	}),
	market({
		country: "SE",
		status: "planned",
		formattingLocale: "sv-SE",
		salaryCurrency: "SEK",
		salaryPeriod: "month",
		documentTerm: "cv",
		internshipTerms: ["praktik", "internship", "trainee"],
		jobSources: [],
	}),
	market({
		country: "BE",
		status: "planned",
		formattingLocale: "nl-BE",
		salaryCurrency: "EUR",
		salaryPeriod: "month",
		documentTerm: "cv",
		internshipTerms: ["stage", "internship", "traineeship"],
		jobSources: [],
	}),
	market({
		country: "AT",
		status: "planned",
		formattingLocale: "de-AT",
		salaryCurrency: "EUR",
		salaryPeriod: "month",
		documentTerm: "cv",
		internshipTerms: ["Praktikum", "Trainee"],
		jobSources: [],
	}),
	market({
		country: "DK",
		status: "planned",
		formattingLocale: "da-DK",
		salaryCurrency: "DKK",
		salaryPeriod: "month",
		documentTerm: "cv",
		internshipTerms: ["praktik", "studiejob", "trainee"],
		jobSources: [],
	}),
	market({
		country: "FI",
		status: "planned",
		formattingLocale: "fi-FI",
		salaryCurrency: "EUR",
		salaryPeriod: "month",
		documentTerm: "cv",
		internshipTerms: ["harjoittelu", "kesätyö", "trainee"],
		jobSources: [],
	}),
	market({
		country: "NO",
		status: "planned",
		formattingLocale: "nb-NO",
		salaryCurrency: "NOK",
		salaryPeriod: "year",
		documentTerm: "cv",
		internshipTerms: ["internship", "sommerjobb", "trainee"],
		jobSources: [],
	}),
	market({
		country: "PL",
		status: "planned",
		formattingLocale: "pl-PL",
		salaryCurrency: "PLN",
		salaryPeriod: "month",
		documentTerm: "cv",
		internshipTerms: ["staż", "praktyki", "internship"],
		jobSources: [],
	}),
	market({
		country: "PT",
		status: "planned",
		formattingLocale: "pt-PT",
		salaryCurrency: "EUR",
		salaryPeriod: "month",
		documentTerm: "cv",
		internshipTerms: ["estágio", "internship"],
		jobSources: [],
	}),
	market({
		country: "LU",
		status: "planned",
		formattingLocale: "fr-LU",
		salaryCurrency: "EUR",
		salaryPeriod: "month",
		documentTerm: "cv",
		internshipTerms: ["stage", "internship"],
		jobSources: [],
	}),
	market({
		country: "CH",
		status: "planned",
		formattingLocale: "de-CH",
		salaryCurrency: "CHF",
		salaryPeriod: "year",
		documentTerm: "cv",
		internshipTerms: ["Praktikum", "stage", "internship"],
		jobSources: [],
	}),
	market({
		country: "AE",
		status: "planned",
		formattingLocale: "en-AE",
		salaryCurrency: "AED",
		salaryPeriod: "month",
		documentTerm: "cv",
		internshipTerms: ["internship", "graduate programme"],
		jobSources: [],
	}),
	market({
		country: "SG",
		status: "planned",
		formattingLocale: "en-SG",
		salaryCurrency: "SGD",
		salaryPeriod: "month",
		documentTerm: "resume",
		internshipTerms: ["internship", "attachment"],
		jobSources: [],
	}),
	market({
		country: "NZ",
		status: "planned",
		formattingLocale: "en-NZ",
		salaryCurrency: "NZD",
		salaryPeriod: "year",
		documentTerm: "cv",
		internshipTerms: ["internship", "graduate programme"],
		jobSources: [],
	}),
	market({
		country: "JP",
		status: "planned",
		formattingLocale: "ja-JP",
		salaryCurrency: "JPY",
		salaryPeriod: "year",
		documentTerm: "cv",
		internshipTerms: ["internship", "インターン", "新卒"],
		jobSources: [],
	}),
];

/** The market for a country, or undefined when lol has none for it (not an error: the app still works there). */
export const marketFor = (country: string | null | undefined): Market | undefined =>
	country ? MARKETS.find((entry) => entry.country === country) : undefined;

/** Whether a country has any verified job source. False for every market today. */
export const hasVerifiedJobCoverage = (country: string | null | undefined): boolean =>
	(marketFor(country)?.jobSources.length ?? 0) > 0;

/** The UK and European markets, in their listed order: shown first wherever a person picks countries. */
export const FOCUS_MARKETS: readonly Market[] = MARKETS.filter((entry) => entry.focus);

/** Countries sorted so the UK and Europe come first, keeping each group's own order. */
export function focusFirst<T>(items: readonly T[], countryOf: (item: T) => string): T[] {
	const focus = new Set(FOCUS_MARKETS.map((entry) => entry.country));
	return [
		...items.filter((item) => focus.has(countryOf(item))),
		...items.filter((item) => !focus.has(countryOf(item))),
	];
}
