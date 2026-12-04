import type { EvaluationContext, ListingFacts } from "./filter";
import type { CareerProfileData } from "@reactive-resume/schema/career";
import type { ListingExplanation, ListingQuery } from "@reactive-resume/schema/listings";
import { evaluate } from "./filter";

/** The search a person's saved preferences describe. Unknown (absent) preferences produce no filter at all. */
export function profileToQuery(profile: CareerProfileData): ListingQuery {
	const query: ListingQuery = {};
	const roles = [...profile.targetRoles, ...(profile.sectors ?? [])];
	if (roles.length) query.roles = roles;
	if (profile.seeking === "job" || profile.seeking === "internship") query.kind = profile.seeking;
	if (profile.searchRegions?.length) query.countries = [...profile.searchRegions];
	if (profile.cities?.length) {
		query.cities = [...profile.cities];
		if (profile.radiusKm !== null && profile.radiusKm !== undefined) query.radiusKm = profile.radiusKm;
	}
	if (profile.arrangements?.length) query.arrangements = [...profile.arrangements];
	// Internship is a kind (chosen in "seeking"), never an employment type (docs/decisions.md D-022).
	if (profile.employmentTypes?.length) query.employmentTypes = [...profile.employmentTypes];
	if (profile.experienceLevel) query.experienceLevel = profile.experienceLevel;
	if (profile.minBase.amount !== null || (profile.maxBase ?? null) !== null) {
		if (profile.minBase.amount !== null) query.salaryMin = profile.minBase.amount;
		if (profile.maxBase !== null && profile.maxBase !== undefined) query.salaryMax = profile.maxBase;
		query.salaryCurrency = profile.minBase.currency;
		query.salaryPeriod = profile.minBase.period;
	}
	if (profile.sponsorshipNeed === "yes") query.sponsorship = "not-denied";
	if (profile.excludedCompanies?.length) query.excludeCompanies = [...profile.excludedCompanies];
	if (profile.excludedKeywords?.length) query.excludeKeywords = [...profile.excludedKeywords];
	if (profile.unknownsPolicy) query.unknowns = profile.unknownsPolicy;
	return query;
}

/**
 * Named reasons, named gaps and named unknowns for one listing against a person's preferences, each with what the
 * listing actually says. There is no score. `skillsToConfirm` are skills the posting names that the person has not
 * recorded: questions to answer, never claims about them.
 */
export function explainMatch(
	query: ListingQuery,
	listing: ListingFacts,
	context: EvaluationContext,
	userSkills: readonly string[],
): ListingExplanation {
	const checks = evaluate(listing, query, context);
	const known = new Set(userSkills.map((skill) => skill.toLocaleLowerCase()));
	const haystack = userSkills.join(" ").toLocaleLowerCase();
	const skillsToConfirm = listing.skills.filter((skill) => {
		const wanted = skill.toLocaleLowerCase();
		return !known.has(wanted) && !haystack.includes(wanted);
	});
	return {
		reasons: checks.filter((entry) => entry.result === "match"),
		gaps: checks.filter((entry) => entry.result === "mismatch"),
		unknowns: checks.filter((entry) => entry.result === "unknown"),
		skillsToConfirm: skillsToConfirm.slice(0, 12),
		sponsorRegister: context.register === "no-register" ? null : (context.registerNote ?? null),
	};
}
