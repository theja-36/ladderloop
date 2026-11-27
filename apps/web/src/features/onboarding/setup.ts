import type { CareerProfileData } from "@reactive-resume/schema/career";
import { ONBOARDING_STEPS } from "@reactive-resume/schema/career";

/**
 * The guided search setup (docs/product-v2/screen-flows.md section 1). Ten questions, each skippable and each editable
 * afterwards. Nothing here infers an answer: residence, device, time zone, nationality and résumé text are never used
 * to fill a field (docs/decisions.md D-019, D-034).
 */
export const SETUP_STEPS = [
	"seeking",
	"roles",
	"level",
	"where",
	"how",
	"pay",
	"sponsorship",
	"authorization",
	"type",
	"resume",
] as const;
export type SetupStepId = (typeof SETUP_STEPS)[number];

if (SETUP_STEPS.length !== ONBOARDING_STEPS) throw new Error("Setup steps and the stored step range have drifted.");

/** A profile that has never been through setup (or skipped out of it) is offered the welcome flow once. */
export function needsOnboarding(profile: Pick<CareerProfileData, "onboarding"> | undefined): boolean {
	return profile !== undefined && profile.onboarding === undefined;
}

export function resumeStep(profile: Pick<CareerProfileData, "onboarding"> | undefined): number {
	const stored = profile?.onboarding;
	if (!stored || stored.status !== "in-progress") return 0;
	return Math.min(Math.max(stored.step, 0), SETUP_STEPS.length - 1);
}

/** "Data analyst, product design\nUX" → three entries, trimmed, de-duplicated ignoring case, capped. */
export function parseList(text: string, max = 20, maxLength = 120): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const raw of text.split(/[,\n;]/)) {
		const entry = raw.trim().slice(0, maxLength);
		const key = entry.toLocaleLowerCase();
		if (!entry || seen.has(key)) continue;
		seen.add(key);
		out.push(entry);
		if (out.length >= max) break;
	}
	return out;
}

export function addToList(list: readonly string[], entry: string, max = 20, maxLength = 120): string[] {
	return parseList([...list, entry].join("\n"), max, maxLength);
}

/** A pay figure the user typed. Empty means "not given"; anything else that is not a plain non-negative number is rejected. */
export function parsePay(input: string): number | null | undefined {
	const cleaned = input.trim().replaceAll(/[\s,_]/g, "");
	if (!cleaned) return null;
	if (!/^\d+(\.\d+)?$/.test(cleaned)) return undefined;
	const value = Number(cleaned);
	return Number.isFinite(value) ? value : undefined;
}

export function payRangeError(min: number | null, max: number | null): "order" | null {
	return min !== null && max !== null && max < min ? "order" : null;
}

export type SetupAnswer = { id: SetupStepId; answered: boolean };

/** Which setup questions currently have an answer in the profile. Absent means unknown, never "no". */
export function answeredSteps(profile: CareerProfileData): SetupAnswer[] {
	const has: Record<SetupStepId, boolean> = {
		seeking: profile.seeking !== undefined,
		roles: profile.targetRoles.length > 0 || (profile.sectors?.length ?? 0) > 0,
		level: profile.experienceLevel !== undefined,
		where:
			(profile.searchRegions?.length ?? 0) > 0 || (profile.cities?.length ?? 0) > 0 || profile.locations.length > 0,
		how: (profile.arrangements?.length ?? 0) > 0,
		pay: profile.minBase.amount !== null || (profile.maxBase ?? null) !== null,
		sponsorship: profile.sponsorshipNeed !== undefined,
		authorization: profile.workAuthorization !== undefined,
		type: (profile.employmentTypes?.length ?? 0) > 0 || Boolean(profile.startDate) || Boolean(profile.availability),
		resume: false,
	};
	return SETUP_STEPS.map((id) => ({ id, answered: has[id] }));
}

/** The numbers Discover needs to say how much of the search is described. */
export function setupProgress(profile: CareerProfileData) {
	const answers = answeredSteps(profile).filter((entry) => entry.id !== "resume");
	const done = answers.filter((entry) => entry.answered).length;
	return { done, total: answers.length, missing: answers.filter((entry) => !entry.answered).map((entry) => entry.id) };
}
