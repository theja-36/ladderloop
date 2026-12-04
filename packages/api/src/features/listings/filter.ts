import type {
	ListingCheck,
	ListingQuery,
	ListingSalary,
	SponsorshipEvidence,
	InternshipDetails,
} from "@reactive-resume/schema/listings";
import { APP_NAME } from "@reactive-resume/utils/brand";
import { cityCoordinates, distanceKm } from "./cities";
import { normalizeName } from "./text";

/**
 * The one engine behind filtering and "why this matched" (docs/product-v2/architecture.md section 5). Every active
 * filter yields a check that is a match, a mismatch, or **unknown** when the listing does not say. Unknown is not
 * "no": the caller's `unknowns` policy decides whether listings with unknown checks are kept. No score is produced.
 */

/** The listing fields the engine reads. */
export type ListingFacts = {
	sourceId: string;
	title: string;
	company: string;
	kind: "job" | "internship";
	country: string | null;
	city: string | null;
	locations: string[];
	arrangement: "remote" | "hybrid" | "onsite" | null;
	employmentType: "full-time" | "part-time" | "contract" | "temporary" | "apprenticeship" | "other" | null;
	team: string | null;
	description: string;
	skills: string[];
	salary: ListingSalary | null;
	postedAt: Date | null;
	deadline: string | null;
	internship: InternshipDetails | null;
	sponsorship: SponsorshipEvidence[];
	firstSeenAt: Date;
};

export type EvaluationContext = {
	now: Date;
	/** What an imported register says about this listing's employer in this listing's market. */
	register: "registered" | "not-listed" | "no-register";
	/** The sentence to show about it: where the fact comes from and what it does not mean (features/sponsors). */
	registerNote?: string | undefined;
};

const DAY = 86_400_000;
const STOP = new Set(["and", "the", "of", "for", "a", "an", "in", "at", "to", "with"]);

const lower = (value: string) => value.toLocaleLowerCase();
const stem = (word: string) =>
	word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
function tokens(phrase: string): string[] {
	return lower(phrase)
		.split(/[^\p{L}\p{N}+#.]+/u)
		.map((word) => word.replaceAll(/^\.+|\.+$/g, ""))
		.filter((word) => word.length > 1 && !STOP.has(word))
		.map(stem);
}
function words(text: string): Set<string> {
	return new Set(tokens(text));
}
function snippet(text: string, phrase: string, radius = 70): string | null {
	const index = lower(text).indexOf(lower(phrase));
	if (index < 0) return null;
	const start = Math.max(0, index - radius);
	const end = Math.min(text.length, index + phrase.length + radius);
	return `${start > 0 ? "…" : ""}${text.slice(start, end).replaceAll(/\s+/g, " ").trim()}${end < text.length ? "…" : ""}`;
}
const quoted = (value: string) => `"${value.replaceAll('"', "'").slice(0, 160)}"`;

/** Whether a title or description clearly signals an entry-level or a senior role. Anything else is unknown. */
export function levelSignal(title: string): "entry" | "senior" | null {
	const text = lower(title);
	if (/\b(senior|sr\.?|staff|principal|lead|head of|director|vp|vice president|manager|architect)\b/.test(text))
		return "senior";
	if (
		/\b(intern|internship|graduate|junior|jr\.?|entry[- ]level|trainee|apprentice|working student|werkstudent|placement)\b/.test(
			text,
		)
	)
		return "entry";
	return null;
}

function check(id: ListingCheck["id"], result: ListingCheck["result"], evidence: string | null): ListingCheck {
	return { id, result, evidence: evidence === null ? null : evidence.slice(0, 400) };
}

function rolesCheck(roles: string[], listing: ListingFacts): ListingCheck {
	const titleWords = words(listing.title);
	const descriptionWords = words(`${listing.description} ${listing.skills.join(" ")} ${listing.team ?? ""}`);
	for (const role of roles) {
		const parts = tokens(role);
		if (parts.length === 0) continue;
		if (parts.every((part) => titleWords.has(part)))
			return check("roles", "match", `The title ${quoted(listing.title)} contains ${quoted(role)}`);
	}
	for (const role of roles) {
		const parts = tokens(role);
		if (parts.length === 0) continue;
		if (parts.every((part) => descriptionWords.has(part)))
			return check(
				"roles",
				"match",
				`${quoted(role)} appears in the description, not the title${snippet(listing.description, role) ? `: ${quoted(snippet(listing.description, role) ?? "")}` : ""}`,
			);
	}
	return check(
		"roles",
		"mismatch",
		`Neither the title ${quoted(listing.title)} nor the description mentions ${roles.map(quoted).join(" or ")}`,
	);
}

function keywordsCheck(query: string, listing: ListingFacts): ListingCheck {
	const wanted = tokens(query);
	if (wanted.length === 0) return check("keywords", "match", null);
	const haystack = words(
		`${listing.title} ${listing.company} ${listing.team ?? ""} ${listing.description} ${listing.skills.join(" ")}`,
	);
	const missing = wanted.filter((word) => !haystack.has(word));
	if (missing.length === 0) {
		const inTitle = wanted.every((word) => words(listing.title).has(word));
		return check(
			"keywords",
			"match",
			inTitle
				? `The title ${quoted(listing.title)} contains ${quoted(query)}`
				: `${quoted(query)} appears in the posting`,
		);
	}
	return check("keywords", "mismatch", `Not found in the posting: ${missing.join(", ")}`);
}

function salaryCheck(query: ListingQuery, listing: ListingFacts): ListingCheck {
	const pay = listing.salary;
	if (!pay) return check("salary", "unknown", null);
	const published = `${pay.min ?? "…"}–${pay.max ?? "…"} ${pay.currency} per ${pay.period}, as published`;
	if (!query.salaryCurrency || !query.salaryPeriod)
		return check("salary", "unknown", `${published}. Choose a currency and period to compare`);
	if (pay.currency !== query.salaryCurrency || pay.period !== query.salaryPeriod)
		return check(
			"salary",
			"unknown",
			`${published}. You asked in ${query.salaryCurrency} per ${query.salaryPeriod}; ${APP_NAME} does not convert`,
		);
	const low = pay.min ?? 0;
	const high = pay.max ?? Number.POSITIVE_INFINITY;
	const wantLow = query.salaryMin ?? 0;
	const wantHigh = query.salaryMax ?? Number.POSITIVE_INFINITY;
	return high >= wantLow && low <= wantHigh
		? check("salary", "match", `${published}, which overlaps your range`)
		: check("salary", "mismatch", `${published}, outside your range`);
}

function locationChecks(query: ListingQuery, listing: ListingFacts): ListingCheck[] {
	const out: ListingCheck[] = [];
	if (query.countries?.length) {
		if (!listing.country)
			out.push(
				check(
					"country",
					"unknown",
					listing.locations.length ? `Location given as ${quoted(listing.locations.join("; "))}` : null,
				),
			);
		else
			out.push(
				query.countries.includes(listing.country)
					? check("country", "match", `Located in ${listing.country}`)
					: check("country", "mismatch", `Located in ${listing.country}`),
			);
	}
	if (query.cities?.length) {
		if (listing.arrangement === "remote" && !listing.city)
			out.push(check("city", "unknown", "Remote, no office city given"));
		else if (!listing.city) out.push(check("city", "unknown", null));
		else {
			const own = normalizeName(listing.city);
			const named = query.cities.find((city) => normalizeName(city) === own);
			if (named) out.push(check("city", "match", `Located in ${listing.city}`));
			else if (query.radiusKm !== undefined) {
				const here = cityCoordinates(listing.city, listing.country);
				const nearest = query.cities
					.map((city) => ({ city, point: cityCoordinates(city, listing.country ?? query.countries?.[0] ?? null) }))
					.filter((entry): entry is { city: string; point: { lat: number; lon: number } } => entry.point !== null)
					.map((entry) => ({ city: entry.city, km: here ? distanceKm(here, entry.point) : Number.NaN }))
					.filter((entry) => Number.isFinite(entry.km))
					.toSorted((a, b) => a.km - b.km)[0];
				if (!here || !nearest)
					out.push(check("city", "unknown", `${listing.city} could not be placed on the distance table`));
				else if (nearest.km <= query.radiusKm)
					out.push(
						check("city", "match", `${listing.city} is about ${Math.round(nearest.km)} km from ${nearest.city}`),
					);
				else
					out.push(
						check("city", "mismatch", `${listing.city} is about ${Math.round(nearest.km)} km from ${nearest.city}`),
					);
			} else out.push(check("city", "mismatch", `Located in ${listing.city}`));
		}
	}
	return out;
}

/** Evaluates every active filter. A filter that is not set produces no check. */
export function evaluate(listing: ListingFacts, query: ListingQuery, context: EvaluationContext): ListingCheck[] {
	const out: ListingCheck[] = [];
	if (query.kind)
		out.push(
			check(
				"kind",
				listing.kind === query.kind ? "match" : "mismatch",
				listing.kind === "internship" ? "An internship" : "A job",
			),
		);
	if (query.roles?.length) out.push(rolesCheck(query.roles, listing));
	if (query.q?.trim()) out.push(keywordsCheck(query.q, listing));
	out.push(...locationChecks(query, listing));

	if (query.arrangements?.length) {
		out.push(
			listing.arrangement === null
				? check("arrangement", "unknown", null)
				: check(
						"arrangement",
						query.arrangements.includes(listing.arrangement) ? "match" : "mismatch",
						`Listed as ${listing.arrangement}`,
					),
		);
	}
	if (query.employmentTypes?.length) {
		out.push(
			listing.employmentType === null
				? check("employment-type", "unknown", null)
				: check(
						"employment-type",
						query.employmentTypes.includes(listing.employmentType) ? "match" : "mismatch",
						`Listed as ${listing.employmentType}`,
					),
		);
	}
	if (query.experienceLevel) {
		const signal = levelSignal(listing.title);
		const wantsEntry =
			query.experienceLevel === "student" ||
			query.experienceLevel === "recent-graduate" ||
			query.experienceLevel === "early-career";
		if (signal === null) out.push(check("experience", "unknown", "The title does not say a level"));
		else if (wantsEntry)
			out.push(
				check(
					"experience",
					signal === "entry" ? "match" : "mismatch",
					`The title ${quoted(listing.title)} reads as ${signal === "entry" ? "entry-level" : "senior"}`,
				),
			);
		else
			out.push(
				check(
					"experience",
					signal === "senior" ? "match" : "mismatch",
					`The title ${quoted(listing.title)} reads as ${signal === "entry" ? "entry-level" : "senior"}`,
				),
			);
	}
	if (query.skills?.length) {
		const text = new Set([...listing.skills.flatMap((entry) => tokens(entry)), ...words(listing.description)]);
		if (listing.skills.length === 0 && listing.description.trim() === "") out.push(check("skills", "unknown", null));
		else {
			const missing = query.skills.filter((skill) => !tokens(skill).every((part) => text.has(part)));
			out.push(
				missing.length === 0
					? check("skills", "match", `Mentions ${query.skills.join(", ")}`)
					: check("skills", "mismatch", `Does not mention ${missing.join(", ")}`),
			);
		}
	}
	if (query.team) {
		out.push(
			listing.team === null
				? check("team", "unknown", null)
				: check(
						"team",
						normalizeName(listing.team).includes(normalizeName(query.team)) ? "match" : "mismatch",
						`Team: ${listing.team}`,
					),
		);
	}
	if (query.salaryMin !== undefined || query.salaryMax !== undefined) out.push(salaryCheck(query, listing));

	if (query.sponsorship && query.sponsorship !== "any") {
		const offers = listing.sponsorship.find((entry) => entry.state === "offers");
		const denies = listing.sponsorship.find((entry) => entry.state === "denies");
		if (query.sponsorship === "offers") {
			out.push(
				offers
					? check("sponsorship", "match", `The posting says: ${quoted(offers.quote)}`)
					: denies
						? check("sponsorship", "mismatch", `The posting says: ${quoted(denies.quote)}`)
						: check("sponsorship", "unknown", null),
			);
		} else if (query.sponsorship === "not-denied") {
			out.push(
				denies
					? check("sponsorship", "mismatch", `The posting says: ${quoted(denies.quote)}`)
					: offers
						? check("sponsorship", "match", `The posting says: ${quoted(offers.quote)}`)
						: check("sponsorship", "unknown", null),
			);
		} else {
			out.push(
				context.register === "registered"
					? check(
							"sponsorship",
							"match",
							context.registerNote ??
								"The employer is on an official sponsor register (this says nothing about this role)",
						)
					: context.register === "not-listed"
						? check(
								"sponsorship",
								"mismatch",
								context.registerNote ?? "The employer was not found on the imported register",
							)
						: check("sponsorship", "unknown", "No register has been imported for this market"),
			);
		}
	}
	if (query.postedWithinDays) {
		out.push(
			listing.postedAt === null
				? check("posted", "unknown", "The source gives no posting date")
				: check(
						"posted",
						context.now.getTime() - listing.postedAt.getTime() <= query.postedWithinDays * DAY ? "match" : "mismatch",
						`Posted ${listing.postedAt.toISOString().slice(0, 10)}`,
					),
		);
	}
	if (query.deadlineWithinDays) {
		if (listing.deadline === null) out.push(check("deadline", "unknown", "No deadline is stated"));
		else {
			const days = (Date.parse(`${listing.deadline}T23:59:59Z`) - context.now.getTime()) / DAY;
			out.push(
				check(
					"deadline",
					days >= 0 && days <= query.deadlineWithinDays ? "match" : "mismatch",
					`Deadline ${listing.deadline}`,
				),
			);
		}
	}
	const wantsInternshipDetails =
		query.internshipMinWeeks !== undefined ||
		query.internshipMaxWeeks !== undefined ||
		query.internshipStartAfter ||
		query.internshipStartBefore;
	if (wantsInternshipDetails) {
		if (listing.kind !== "internship") {
			if (query.internshipMinWeeks !== undefined || query.internshipMaxWeeks !== undefined)
				out.push(check("internship-length", "mismatch", "Not an internship"));
			if (query.internshipStartAfter || query.internshipStartBefore)
				out.push(check("internship-start", "mismatch", "Not an internship"));
		} else {
			if (query.internshipMinWeeks !== undefined || query.internshipMaxWeeks !== undefined) {
				const weeks = listing.internship?.durationWeeks ?? null;
				out.push(
					weeks === null
						? check("internship-length", "unknown", "Length is not stated")
						: check(
								"internship-length",
								weeks >= (query.internshipMinWeeks ?? 0) &&
									weeks <= (query.internshipMaxWeeks ?? Number.POSITIVE_INFINITY)
									? "match"
									: "mismatch",
								`${weeks} weeks`,
							),
				);
			}
			if (query.internshipStartAfter || query.internshipStartBefore) {
				const start = listing.internship?.startDate ?? null;
				out.push(
					start === null
						? check("internship-start", "unknown", "Start date is not stated")
						: check(
								"internship-start",
								(!query.internshipStartAfter || start >= query.internshipStartAfter) &&
									(!query.internshipStartBefore || start <= query.internshipStartBefore)
									? "match"
									: "mismatch",
								`Starts ${start}`,
							),
				);
			}
		}
	}
	if (query.employer)
		out.push(
			check(
				"employer",
				normalizeName(listing.company).includes(normalizeName(query.employer)) ? "match" : "mismatch",
				listing.company,
			),
		);
	if (query.source) out.push(check("source", listing.sourceId === query.source ? "match" : "mismatch", null));
	if (query.newSince)
		out.push(
			check(
				"new-since",
				listing.firstSeenAt.getTime() > Date.parse(query.newSince) ? "match" : "mismatch",
				`First seen ${listing.firstSeenAt.toISOString().slice(0, 10)}`,
			),
		);

	// Exclusions are the user's own and always apply.
	const company = normalizeName(listing.company);
	const excludedCompany = query.excludeCompanies?.find((name) => {
		const excluded = normalizeName(name);
		return excluded.length > 0 && (company === excluded || company.includes(excluded));
	});
	if (excludedCompany) out.push(check("excluded-company", "mismatch", `You excluded ${quoted(excludedCompany)}`));
	if (query.excludeKeywords?.length) {
		const haystack = lower(`${listing.title}\n${listing.description}`);
		const hit = query.excludeKeywords.find((word) => haystack.includes(lower(word)));
		if (hit) out.push(check("excluded-keyword", "mismatch", `Contains ${quoted(hit)}, which you excluded`));
	}
	return out;
}

export type Verdict = { passes: boolean; hasUnknown: boolean; hasMismatch: boolean };

/** `include` keeps listings whose checks include unknowns; `exclude` drops them. A mismatch always drops. */
export function verdict(checks: ListingCheck[], policy: "include" | "exclude" = "include"): Verdict {
	const hasMismatch = checks.some((entry) => entry.result === "mismatch");
	const hasUnknown = checks.some((entry) => entry.result === "unknown");
	return { passes: !hasMismatch && (policy === "include" || !hasUnknown), hasUnknown, hasMismatch };
}
