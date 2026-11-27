import type { CheckId, ListingQuery, ListingSalary } from "@reactive-resume/schema/listings";
import { t } from "@lingui/core/macro";
import { countryName } from "@reactive-resume/utils/region";

/** Pay exactly as published: the figures, currency and period the source gave. Nothing is converted. */
export function salaryText(salary: ListingSalary | null, locale = "en"): string | null {
	if (!salary || (salary.min === null && salary.max === null)) return null;
	const money = (value: number) =>
		new Intl.NumberFormat(locale, {
			style: "currency",
			currency: salary.currency,
			maximumFractionDigits: 0,
		}).format(value);
	const period = { hour: t`per hour`, month: t`per month`, year: t`per year` }[salary.period];
	const range =
		salary.min !== null && salary.max !== null && salary.min !== salary.max
			? `${money(salary.min)} – ${money(salary.max)}`
			: money((salary.min ?? salary.max) as number);
	return `${range} ${period}`;
}

/** "3 days ago", "today", from an ISO timestamp. Never rounds a future date into the past. */
export function relativeDays(iso: string | null, now = new Date(), locale = "en"): string | null {
	if (!iso) return null;
	const then = new Date(iso).getTime();
	if (Number.isNaN(then)) return null;
	const days = Math.floor((now.getTime() - then) / 86_400_000);
	return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-Math.max(days, 0), "day");
}

export function checkLabel(id: CheckId): string {
	switch (id) {
		case "kind": {
			return t`Job or internship`;
		}
		case "keywords": {
			return t`Search words`;
		}
		case "roles": {
			return t`Role`;
		}
		case "experience": {
			return t`Experience level`;
		}
		case "country": {
			return t`Country`;
		}
		case "city": {
			return t`City`;
		}
		case "arrangement": {
			return t`Remote, hybrid or on-site`;
		}
		case "employment-type": {
			return t`Employment type`;
		}
		case "skills": {
			return t`Skills`;
		}
		case "team": {
			return t`Team`;
		}
		case "salary": {
			return t`Published pay`;
		}
		case "sponsorship": {
			return t`Visa sponsorship`;
		}
		case "posted": {
			return t`Posted`;
		}
		case "deadline": {
			return t`Deadline`;
		}
		case "internship-length": {
			return t`Internship length`;
		}
		case "internship-start": {
			return t`Internship start`;
		}
		case "employer": {
			return t`Employer`;
		}
		case "source": {
			return t`Source`;
		}
		case "excluded-company": {
			return t`Excluded company`;
		}
		case "excluded-keyword": {
			return t`Excluded words`;
		}
		case "new-since": {
			return t`New since`;
		}
	}
}

/** How many filters are set, for the badge on the Filters button. Policy and paging are not filters. */
export function activeFilterCount(query: ListingQuery): number {
	return Object.entries(query).filter(([key, value]) => {
		if (key === "unknowns" || key === "radiusKm" || key === "salaryCurrency" || key === "salaryPeriod") return false;
		if (value === undefined || value === null || value === "") return false;
		return !(Array.isArray(value) && value.length === 0);
	}).length;
}

/** Drops empty values so the server receives only filters the person set. */
export function cleanQuery(query: ListingQuery): ListingQuery {
	return Object.fromEntries(
		Object.entries(query).filter(([, value]) => {
			if (value === undefined || value === null || value === "") return false;
			return !(Array.isArray(value) && value.length === 0);
		}),
	) as ListingQuery;
}

/** The criteria in a query as short phrases, so "For you" can say what it is matching on. */
export function describeQuery(query: ListingQuery, locale = "en"): string[] {
	const parts: string[] = [];
	if (query.kind) parts.push(query.kind === "internship" ? t`Internships` : t`Jobs`);
	if (query.roles?.length) parts.push(t`Roles: ${query.roles.join(", ")}`);
	if (query.q) parts.push(t`Words: ${query.q}`);
	if (query.experienceLevel) parts.push(t`Level: ${query.experienceLevel}`);
	if (query.countries?.length) {
		const names = query.countries.map((code) => countryName(code, locale)).join(", ");
		parts.push(t`Countries: ${names}`);
	}
	if (query.cities?.length) parts.push(t`Cities: ${query.cities.join(", ")}`);
	if (query.arrangements?.length) parts.push(t`Arrangement: ${query.arrangements.join(", ")}`);
	if (query.employmentTypes?.length) parts.push(t`Type: ${query.employmentTypes.join(", ")}`);
	if (query.skills?.length) parts.push(t`Skills: ${query.skills.join(", ")}`);
	if (query.salaryMin !== undefined || query.salaryMax !== undefined)
		parts.push(t`Published pay ${query.salaryMin ?? ""}–${query.salaryMax ?? ""} ${query.salaryCurrency ?? ""}`.trim());
	if (query.sponsorship && query.sponsorship !== "any") parts.push(t`Sponsorship evidence: ${query.sponsorship}`);
	if (query.postedWithinDays) parts.push(t`Posted in the last ${query.postedWithinDays} days`);
	if (query.deadlineWithinDays) parts.push(t`Closing within ${query.deadlineWithinDays} days`);
	if (query.excludeCompanies?.length) parts.push(t`Leaving out ${query.excludeCompanies.length} companies`);
	return parts;
}

/** Days until a date-only deadline, counted in whole days from the start of today. Negative once it has passed. */
export function daysUntil(deadline: string | null, now = new Date()): number | null {
	if (!deadline) return null;
	const end = new Date(`${deadline}T23:59:59`).getTime();
	if (Number.isNaN(end)) return null;
	return Math.floor((end - now.getTime()) / 86_400_000);
}

/** "Closes in 5 days", "Closes today", "Deadline passed". Only from a deadline the source stated. */
export function deadlineText(deadline: string | null, now = new Date()): string | null {
	const days = daysUntil(deadline, now);
	if (days === null) return null;
	if (days < 0) return t`Deadline passed`;
	if (days === 0) return t`Closes today`;
	if (days === 1) return t`Closes tomorrow`;
	return t`Closes in ${days} days`;
}

/** A listing not successfully checked for this long is shown as stale. The number is a product choice, not a source's. */
export const STALE_AFTER_DAYS = 14;
export function isStale(lastCheckedAt: string, now = new Date()): boolean {
	return now.getTime() - new Date(lastCheckedAt).getTime() > STALE_AFTER_DAYS * 86_400_000;
}

/** Up to two initials for an employer tile. Decoration only: it carries no meaning a screen reader needs. */
export function monogram(company: string): string {
	const words = company.trim().split(/\s+/).filter(Boolean);
	return ((words[0]?.[0] ?? "") + (words.length > 1 ? (words[1]?.[0] ?? "") : "")).toUpperCase() || "?";
}
