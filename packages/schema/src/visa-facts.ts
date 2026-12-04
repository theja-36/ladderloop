import z from "zod";

/**
 * Published figures about work routes that students and graduates ask about, per country (UK and Europe first). Each
 * fact quotes its official page and the date it was read. They are facts to check, never a decision: LadderLoop does
 * not say anyone is or is not eligible, rules change, and the official page always wins. Figures a page did not let
 * us read are left out rather than written from memory (Germany's EU Blue Card page blocked automated reading).
 */
export const visaFactSchema = z.strictObject({
	id: z.string(),
	country: z.string().regex(/^[A-Z]{2}$/),
	route: z.string(),
	/** One plain sentence: what the figure is. */
	summary: z.string(),
	/** A pay figure the route names, gross, with its period; null for facts that are not pay (a visa's length). */
	amount: z
		.strictObject({
			value: z.number().positive(),
			currency: z.string().regex(/^[A-Z]{3}$/),
			period: z.enum(["year", "month"]),
		})
		.nullable(),
	/** Who the figure is for, in the page's own terms. */
	appliesTo: z.string(),
	sourceUrl: z.url(),
	/** What the page says about when the figure applies, or that it does not say. */
	validity: z.string(),
	/** When LadderLoop read the page. Older than a few months means it may have changed. */
	checkedOn: z.iso.date(),
});
export type VisaFact = z.infer<typeof visaFactSchema>;

const CHECKED = "2026-12-04";
const UK_SKILLED = "https://www.gov.uk/skilled-worker-visa/your-job";
const UK_LESS = "https://www.gov.uk/skilled-worker-visa/when-you-can-be-paid-less";
const UK_GRADUATE = "https://www.gov.uk/graduate-visa";
const NL_AMOUNTS = "https://ind.nl/en/required-amounts-income-requirements";
const IE_CSEP =
	"https://enterprise.gov.ie/en/what-we-do/workplace-and-skills/employment-permits/permit-types/critical-skills-employment-permit/";
const IE_GEP =
	"https://enterprise.gov.ie/en/what-we-do/workplace-and-skills/employment-permits/permit-types/general-employment-permit/";

const fact = (entry: VisaFact): VisaFact => visaFactSchema.parse(entry);

export const VISA_FACTS: readonly VisaFact[] = [
	fact({
		id: "gb-skilled-worker-general",
		country: "GB",
		route: "Skilled Worker visa",
		summary: "The usual minimum is £41,700 a year, or the going rate for the job if that is higher.",
		amount: { value: 41_700, currency: "GBP", period: "year" },
		appliesTo: "Most Skilled Worker jobs",
		sourceUrl: UK_SKILLED,
		validity: "Current figure on the page; the page shows no update date.",
		checkedOn: CHECKED,
	}),
	fact({
		id: "gb-skilled-worker-new-entrant",
		country: "GB",
		route: "Skilled Worker visa",
		summary:
			"A lower minimum of £33,400 a year (and 70% of the going rate) can apply to new entrants: under 26, on a Student or Graduate visa, recently on one, or in professional training.",
		amount: { value: 33_400, currency: "GBP", period: "year" },
		appliesTo: "New entrants, as gov.uk defines them",
		sourceUrl: UK_LESS,
		validity:
			"Current figure on the page; the page shows no update date. Time in the UK on these grounds is capped at 4 years.",
		checkedOn: CHECKED,
	}),
	fact({
		id: "gb-graduate-length",
		country: "GB",
		route: "Graduate visa",
		summary:
			"Lasts 2 years for applications made on or before 31 December 2026 and 18 months from 1 January 2027 (3 years after a PhD). No job offer or sponsor is needed.",
		amount: null,
		appliesTo: "People in the UK on a Student visa who completed an eligible course",
		sourceUrl: UK_GRADUATE,
		validity: "The page states the change on 1 January 2027.",
		checkedOn: CHECKED,
	}),
	fact({
		id: "nl-hsm-30-plus",
		country: "NL",
		route: "Highly skilled migrant",
		summary: "€5,942 gross a month for people aged 30 or older, not counting holiday allowance.",
		amount: { value: 5_942, currency: "EUR", period: "month" },
		appliesTo: "Aged 30 or older",
		sourceUrl: NL_AMOUNTS,
		validity: "2026 amounts; the IND changes them every 1 January.",
		checkedOn: CHECKED,
	}),
	fact({
		id: "nl-hsm-under-30",
		country: "NL",
		route: "Highly skilled migrant",
		summary: "€4,357 gross a month for people younger than 30, not counting holiday allowance.",
		amount: { value: 4_357, currency: "EUR", period: "month" },
		appliesTo: "Younger than 30",
		sourceUrl: NL_AMOUNTS,
		validity: "2026 amounts; the IND changes them every 1 January.",
		checkedOn: CHECKED,
	}),
	fact({
		id: "nl-hsm-graduate",
		country: "NL",
		route: "Highly skilled migrant",
		summary:
			"A reduced €3,122 gross a month applies within 3 years of graduating or during the orientation year for highly educated persons.",
		amount: { value: 3_122, currency: "EUR", period: "month" },
		appliesTo: "Recent graduates and the orientation year, as the IND defines them",
		sourceUrl: NL_AMOUNTS,
		validity: "2026 amounts; the IND changes them every 1 January.",
		checkedOn: CHECKED,
	}),
	fact({
		id: "nl-blue-card",
		country: "NL",
		route: "European Blue Card",
		summary: "€5,942 gross a month, or €4,754 for graduates applying within 3 years of graduating.",
		amount: { value: 5_942, currency: "EUR", period: "month" },
		appliesTo: "EU Blue Card applicants",
		sourceUrl: NL_AMOUNTS,
		validity: "2026 amounts; the IND changes them every 1 January.",
		checkedOn: CHECKED,
	}),
	fact({
		id: "ie-critical-skills",
		country: "IE",
		route: "Critical Skills Employment Permit",
		summary:
			"€40,904 a year for listed critical-skills occupations with a relevant degree (€36,848 if the degree was awarded in the 12 months before applying), or over €68,911 for most other occupations.",
		amount: { value: 40_904, currency: "EUR", period: "year" },
		appliesTo: "Occupations on Ireland's Critical Skills Occupations List",
		sourceUrl: IE_CSEP,
		validity: "Current figures on the page; the page does not say from when they apply.",
		checkedOn: CHECKED,
	}),
	fact({
		id: "ie-general-permit",
		country: "IE",
		route: "General Employment Permit",
		summary:
			"Generally €36,605 a year, or €34,009 for someone with a relevant degree from an Irish college awarded in the previous 12 months.",
		amount: { value: 36_605, currency: "EUR", period: "year" },
		appliesTo: "Occupations not on Ireland's ineligible list",
		sourceUrl: IE_GEP,
		validity: "Current figures on the page; the page does not say from when they apply.",
		checkedOn: CHECKED,
	}),
];

export const visaFactsFor = (country: string | null | undefined): VisaFact[] =>
	country ? VISA_FACTS.filter((entry) => entry.country === country) : [];

/**
 * How a listing's published pay compares with a pay figure, when that can be said honestly: the same currency and the
 * same period only (no conversion, no assumptions about bonuses or allowances). Null when it cannot be compared.
 */
export function comparePay(
	salary: { min: number | null; max: number | null; currency: string; period: string } | null,
	figure: VisaFact["amount"],
): "above" | "below" | "spans" | null {
	if (!salary || !figure || salary.currency !== figure.currency || salary.period !== figure.period) return null;
	const low = salary.min ?? salary.max;
	const high = salary.max ?? salary.min;
	if (low === null || high === null) return null;
	if (low >= figure.value) return "above";
	if (high < figure.value) return "below";
	return "spans";
}
