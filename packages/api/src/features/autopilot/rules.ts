import type {
	AutopilotKind,
	AutopilotQuietHours,
	AutopilotSettings,
	AutopilotStrength,
} from "@reactive-resume/schema/autopilot";
import type { ListingExplanation, ListingView } from "@reactive-resume/schema/listings";
import { normalizeOrganisationName } from "@reactive-resume/utils/sponsor-name";

/** Pure decisions, kept apart from the database so each rule has a plain unit test. */

/**
 * How much of a person's own criteria a listing meets (there is no match score):
 * `strong`: nothing unmet, at least four met and at most one the listing does not say;
 * `good`: nothing unmet and at least one met; `any`: everything else that passed the saved search.
 */
export function strengthOf(explanation: Pick<ListingExplanation, "reasons" | "gaps" | "unknowns">): AutopilotStrength {
	const met = explanation.reasons.length;
	if (explanation.gaps.length === 0 && met >= 4 && explanation.unknowns.length <= 1) return "strong";
	if (explanation.gaps.length === 0 && met >= 1) return "good";
	return "any";
}

const RANK: Record<AutopilotStrength, number> = { any: 0, good: 1, strong: 2 };
export const meetsStrength = (found: AutopilotStrength, wanted: AutopilotStrength) => RANK[found] >= RANK[wanted];

/** The kind a person filters by. A listing that does not say (no employment type) has none: it is never assumed. */
export function kindOf(listing: Pick<ListingView, "kind" | "employmentType">): AutopilotKind | null {
	if (listing.kind === "internship") return "internship";
	const type = listing.employmentType;
	return type === "full-time" || type === "part-time" || type === "contract" ? type : null;
}

const toMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/** Whether `now` falls inside the person's quiet hours in their timezone. A window that crosses midnight is handled. */
export function inQuietHours(quiet: AutopilotQuietHours, now: Date): boolean {
	if (!quiet.enabled) return false;
	const parts = new Intl.DateTimeFormat("en-GB", {
		timeZone: quiet.timezone,
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).formatToParts(now);
	const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
	const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
	const current = hour * 60 + minute;
	const start = toMinutes(quiet.start);
	const end = toMinutes(quiet.end);
	if (start === end) return false;
	return start < end ? current >= start && current < end : current >= start || current < end;
}

export type Skip =
	| "excluded-employer"
	| "kind-not-wanted"
	| "kind-unknown"
	| "country-not-wanted"
	| "not-on-sponsor-register"
	| "too-weak";

/** Whether the person's autopilot settings allow preparing for this listing, and the first reason if not. */
export function settingsAllow(
	settings: Pick<
		AutopilotSettings,
		"kinds" | "countries" | "onlySponsorRegister" | "excludedEmployers" | "minStrength"
	>,
	listing: Pick<ListingView, "kind" | "employmentType" | "country" | "company" | "sponsorRegisters">,
	strength: AutopilotStrength,
): Skip | null {
	const norm = normalizeOrganisationName(listing.company);
	if (settings.excludedEmployers.some((entry) => entry.norm === norm)) return "excluded-employer";
	const kind = kindOf(listing);
	if (settings.kinds.length < 4) {
		if (!kind) return "kind-unknown";
		if (!settings.kinds.includes(kind)) return "kind-not-wanted";
	}
	if (settings.countries.length && listing.country && !settings.countries.includes(listing.country))
		return "country-not-wanted";
	// A listing that does not name a country is not assumed to be in one; with a country list set, it is left out.
	if (settings.countries.length && !listing.country) return "country-not-wanted";
	if (settings.onlySponsorRegister && !listing.sponsorRegisters.some((entry) => entry.match === "exact"))
		return "not-on-sponsor-register";
	if (!meetsStrength(strength, settings.minStrength)) return "too-weak";
	return null;
}
