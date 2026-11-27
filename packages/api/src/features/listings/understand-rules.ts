/**
 * Reading filters out of a search sentence with rules, and holding a model's answer to what the sentence says.
 * Pure: no model, no database, nothing logged.
 */
import type { ListingQuery } from "@reactive-resume/schema/listings";
import z from "zod";
import { AI_TASK_POLICY } from "@reactive-resume/ai/task-policy";
import { employmentTypeSchema, workArrangementSchema } from "@reactive-resume/schema/applications/opportunity";
import { experienceLevelSchema } from "@reactive-resume/schema/career";
import { listingQuerySchema, sponsorshipFilterSchema } from "@reactive-resume/schema/listings";
import { CITY_NAMES } from "./cities";
import { countryFromText } from "./location";

export const MAX_UNDERSTAND_CHARS = AI_TASK_POLICY["query-understanding"].maxInputChars;

const COUNTRY_PHRASES: [RegExp, string][] = [
	[/\bunited states\b|\busa\b|\bu\.s\.a?\.?(?=\s|$)|\bin the us\b/i, "US"],
	[/\bunited kingdom\b|\buk\b|\bbritain\b|\bengland\b|\bscotland\b|\bwales\b/i, "GB"],
	[/\bindia\b/i, "IN"],
	[/\baustralia\b/i, "AU"],
	[/\bireland\b/i, "IE"],
	[/\bgermany\b/i, "DE"],
	[/\bnetherlands\b/i, "NL"],
	[/\bfrance\b/i, "FR"],
	[/\bspain\b/i, "ES"],
	[/\bportugal\b/i, "PT"],
	[/\bsweden\b/i, "SE"],
	[/\bdenmark\b/i, "DK"],
	[/\bswitzerland\b/i, "CH"],
	[/\bbelgium\b/i, "BE"],
	[/\baustria\b/i, "AT"],
	[/\bpoland\b/i, "PL"],
	[/\bitaly\b/i, "IT"],
	[/\bfinland\b/i, "FI"],
	[/\bnorway\b/i, "NO"],
	[/\bcanada\b/i, "CA"],
];

const escapeRegex = (value: string) => value.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Words that carry no filter and are not part of a role. */
const FILLER = new Set(
	"a an and any anywhere are as at be but find for from i in is job jobs looking me my near of on or please position positions posted role roles search show some that the this to want with work working".split(
		" ",
	),
);

export function understandWithRules(text: string): ListingQuery {
	let rest = ` ${text.trim().slice(0, MAX_UNDERSTAND_CHARS)} `;
	const query: ListingQuery = {};
	// "Not remote", "except London": there is no filter for leaving something out, so the phrase sets nothing.
	const negation = /\b(?:not|no|except|excluding|apart from|other than)\s+(?:(?:in|an?)\s+)?$/i;
	const take = (pattern: RegExp) => {
		const found = pattern.exec(rest);
		if (!found) return null;
		const before = rest.slice(0, found.index);
		const negated = negation.exec(before);
		rest = `${negated ? before.slice(0, negated.index) : before} ${rest.slice(found.index + found[0].length)}`;
		return negated ? null : found;
	};

	// "No sponsorship needed" is about the person, not a filter; leave sponsorship unset.
	if (!take(/\b(no|without|don'?t need|do not need)\s+(visa\s+)?sponsorship(\s+needed|\s+required)?\b/i)) {
		if (take(/\b(visa\s+sponsorship|visa\s+sponsor(ed)?|with\s+sponsorship|sponsorship|sponsor\s+visas?|visa)\b/i))
			query.sponsorship = "offers";
	}

	// Pay is not read from a sentence: the currency and period would be guesses. Dropped so it isn't read as a role.
	take(
		/\b(?:(?:paying|salary|earning|pay)(?:\s+(?:of|over|above|at least|more than|from|under|up to))?|over|above|at least|more than|under|up to)\s+(?:[£$€₹]\s?)?\d[\d,.]*\s?(?:k|lpa)?(?![\p{L}\p{N}])(?!\s*years?)/iu,
	);
	take(/[£$€₹]\s?\d[\d,.]*\s?k?(?![\p{L}\p{N}])/iu);

	if (take(/\b(internships?|interns?|placements?|co-?ops?|vacation schemes?)\b/i)) query.kind = "internship";

	const arrangements = new Set<z.infer<typeof workArrangementSchema>>();
	if (take(/\b(fully\s+)?remote\b|\bwork(ing)? from home\b/i)) arrangements.add("remote");
	if (take(/\bhybrid\b/i)) arrangements.add("hybrid");
	if (take(/\bon-?site\b|\bin[- ]office\b/i)) arrangements.add("onsite");
	if (arrangements.size) query.arrangements = [...arrangements];

	const types = new Set<z.infer<typeof employmentTypeSchema>>();
	if (take(/\bfull[- ]?time\b/i)) types.add("full-time");
	if (take(/\bpart[- ]?time\b/i)) types.add("part-time");
	if (take(/\bcontract(or)?\b/i)) types.add("contract");
	if (take(/\btemporary\b|\btemp\b/i)) types.add("temporary");
	if (take(/\bapprenticeships?\b/i)) types.add("apprenticeship");
	if (types.size) query.employmentTypes = [...types];

	if (take(/\b(new |recent )?graduate\b|\bgrad\b|\bentry[- ]level\b/i)) query.experienceLevel = "recent-graduate";
	else if (take(/\bstudents?\b/i)) query.experienceLevel = "student";
	else if (take(/\bearly[- ]career\b|\bjunior\b/i)) query.experienceLevel = "early-career";
	else if (take(/\bsenior\b|\bexperienced\b/i)) query.experienceLevel = "experienced";

	if (take(/\b(posted\s+)?(today|in the last day|last 24 hours)\b/i)) query.postedWithinDays = 1;
	else if (take(/\b(posted\s+)?(this|past|last) week\b/i)) query.postedWithinDays = 7;
	else if (take(/\b(posted\s+)?(this|past|last) month\b/i)) query.postedWithinDays = 30;
	if (take(/\bclosing soon\b/i)) query.deadlineWithinDays = 14;

	const cities: string[] = [];
	for (const city of CITY_NAMES)
		if (take(new RegExp(`(?<![\\p{L}])${escapeRegex(city)}(?![\\p{L}])`, "iu"))) cities.push(city);
	if (cities.length) query.cities = cities;

	const countries = new Set<string>();
	for (const [pattern, code] of COUNTRY_PHRASES) if (take(pattern)) countries.add(code);
	if (countries.size) query.countries = [...countries].slice(0, 10);

	const words = rest
		.replaceAll(/[^\p{L}\p{N}+#./ -]/gu, " ")
		.split(/\s+/)
		.map((word) => word.replace(/[./-]+$/, ""))
		.filter((word) => word && !FILLER.has(word.toLowerCase()));
	if (words.length) query.roles = [words.join(" ").slice(0, 120)];

	return listingQuerySchema.parse(query);
}

/** Only the filters a sentence can express. Anything else a model returns is discarded. */
const modelQuerySchema = z.object({
	roles: z.array(z.string().trim().min(1).max(120)).max(5).nullish(),
	kind: z.enum(["job", "internship"]).nullish(),
	countries: z.array(z.string().trim().max(60)).max(10).nullish(),
	cities: z.array(z.string().trim().min(1).max(120)).max(10).nullish(),
	arrangements: z.array(workArrangementSchema).max(3).nullish(),
	employmentTypes: z.array(employmentTypeSchema).max(6).nullish(),
	experienceLevel: experienceLevelSchema.nullish(),
	sponsorship: sponsorshipFilterSchema.nullish(),
	postedWithinDays: z.number().int().min(1).max(365).nullish(),
});

/** Keeps only what the sentence can support: a place must appear in it, and sponsorship must be mentioned. */
export function groundModelQuery(raw: unknown, text: string): ListingQuery {
	const parsed = modelQuerySchema.parse(raw);
	const said = text.toLowerCase();
	const rules = understandWithRules(text);
	const cities = parsed.cities?.filter((city) => said.includes(city.toLowerCase()));
	const countries = parsed.countries
		?.map((value) => countryFromText(value))
		.filter((code): code is string => code !== null && Boolean(rules.countries?.includes(code)));
	const roles = parsed.roles?.filter((role) =>
		role
			.toLowerCase()
			.split(/\s+/)
			.some((word) => word.length > 2 && said.includes(word.replace(/s$/, ""))),
	);
	return listingQuerySchema.parse(
		Object.fromEntries(
			Object.entries({
				roles,
				kind: parsed.kind,
				countries,
				cities,
				arrangements: parsed.arrangements?.filter((value) => rules.arrangements?.includes(value)),
				employmentTypes: parsed.employmentTypes?.filter((value) => rules.employmentTypes?.includes(value)),
				experienceLevel: rules.experienceLevel ? parsed.experienceLevel : undefined,
				sponsorship: /visa|sponsor/i.test(text) ? rules.sponsorship : undefined,
				postedWithinDays: rules.postedWithinDays,
			}).filter(([, value]) => value != null && !(Array.isArray(value) && value.length === 0)),
		),
	);
}
