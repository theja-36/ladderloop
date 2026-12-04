import type {
	AutopilotItem,
	AutopilotKind,
	AutopilotProposal,
	AutopilotQuestion,
	AutopilotSettings,
} from "@reactive-resume/schema/autopilot";
import type { SponsorLookupResult } from "@reactive-resume/schema/sponsors";
import { AUTOPILOT_MAX_PER_DAY, isAskingInput, isAwaitingReview } from "@reactive-resume/schema/autopilot";

/**
 * The pure rules behind the autopilot screens. Autopilot only prepares: nothing here approves or sends, and approval of
 * a packet stays on the application queue, one packet at a time (docs/decisions.md D-077, D-082).
 */

/**
 * A `[bracketed blank]` is something only the person can say. A letter that still has one cannot be accepted. Same rule
 * as the server (`autopilot/draft.ts`), so a short bracket such as `[1]` never blocks Accept.
 */
export const hasBlank = (text: string): boolean => /\[[^\]]{8,}\]/.test(text);

export type InboxView = "ready" | "needs-input" | "proposals";

/** The three groups the inbox shows. An item may be in "proposals" and "ready" at once; the groups are filters. */
export function itemsForView(items: readonly AutopilotItem[], view: InboxView): AutopilotItem[] {
	const live = items.filter((item) => item.state !== "dismissed");
	if (view === "needs-input") return live.filter(isAskingInput);
	if (view === "proposals")
		return live.filter((item) => (isAwaitingReview(item) || isAskingInput(item)) && pendingProposals(item).length > 0);
	return live.filter(isAwaitingReview);
}

export const pendingProposals = (item: AutopilotItem): AutopilotProposal[] =>
	item.proposals.filter((proposal) => proposal.status === "pending");

export const openQuestions = (item: AutopilotItem): AutopilotQuestion[] =>
	item.questions.filter((question) => !question.answered);

/** Questions the inbox itself can take an answer to. The others are settled elsewhere and shown with a link. */
export const ANSWERABLE_KINDS: ReadonlySet<AutopilotQuestion["kind"]> = new Set([
	"letter-reason",
	"letter-experience",
	"choose-resume",
	"skill-confirm",
]);
export const isAnswerable = (question: AutopilotQuestion): boolean => ANSWERABLE_KINDS.has(question.kind);

/** What is left before the person can approve this packet on the queue screen, in plain counts. */
export function remainingWork(item: AutopilotItem): { questions: number; drafts: number } {
	return {
		questions: openQuestions(item).filter((question) => question.blocking).length,
		drafts: pendingProposals(item).length,
	};
}

export type SponsorTone = "listed" | "possible" | "not-found" | "no-register";

/**
 * A register lookup, reduced to one tone for a badge. `listed` only for exact and same-words matches; a spaced or
 * joined spelling is only "possible: check"; no register at all is never "not found" (nothing can be said).
 */
export function sponsorTone(result: Pick<SponsorLookupResult, "registerAvailable" | "listed" | "rule">): SponsorTone {
	if (!result.registerAvailable) return "no-register";
	if (result.listed) return "listed";
	return result.rule ? "possible" : "not-found";
}

/** The settings the form edits. Countries are kept as typed text until they are saved. */
export type SettingsDraft = {
	enabled: boolean;
	maxPerDay: number;
	minStrength: AutopilotSettings["minStrength"];
	kinds: AutopilotKind[];
	countries: string;
	onlySponsorRegister: boolean;
	quietHours: AutopilotSettings["quietHours"];
};

export const draftFromSettings = (settings: AutopilotSettings): SettingsDraft => ({
	enabled: settings.enabled,
	maxPerDay: settings.maxPerDay,
	minStrength: settings.minStrength,
	kinds: [...settings.kinds],
	countries: settings.countries.join(", "),
	onlySponsorRegister: settings.onlySponsorRegister,
	quietHours: { ...settings.quietHours },
});

/** Two-letter country codes from free text ("gb, de  ie"). Anything that is not a code is returned as `invalid`. */
export function parseCountries(text: string): { codes: string[]; invalid: string[] } {
	const codes: string[] = [];
	const invalid: string[] = [];
	for (const word of text.split(/[\s,;]+/).filter(Boolean)) {
		const code = word.toUpperCase();
		if (/^[A-Z]{2}$/.test(code)) {
			if (!codes.includes(code)) codes.push(code);
		} else invalid.push(word);
	}
	return { codes, invalid };
}

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * The fields that differ from what is saved, as the update input. `enabled` is only sent when it changed, because
 * turning autopilot on is limited to a signed-in session and starts from that moment.
 */
export function settingsPatch(saved: AutopilotSettings, draft: SettingsDraft) {
	const patch: {
		enabled?: boolean;
		maxPerDay?: number;
		minStrength?: AutopilotSettings["minStrength"];
		kinds?: AutopilotKind[];
		countries?: string[];
		onlySponsorRegister?: boolean;
		quietHours?: AutopilotSettings["quietHours"];
	} = {};
	if (draft.enabled !== saved.enabled) patch.enabled = draft.enabled;
	if (draft.maxPerDay !== saved.maxPerDay) patch.maxPerDay = draft.maxPerDay;
	if (draft.minStrength !== saved.minStrength) patch.minStrength = draft.minStrength;
	if (!sameList([...draft.kinds].sort(), [...saved.kinds].sort())) patch.kinds = draft.kinds;
	const { codes } = parseCountries(draft.countries);
	if (!sameList(codes, saved.countries)) patch.countries = codes;
	if (draft.onlySponsorRegister !== saved.onlySponsorRegister) patch.onlySponsorRegister = draft.onlySponsorRegister;
	const q = draft.quietHours;
	const s = saved.quietHours;
	if (q.enabled !== s.enabled || q.start !== s.start || q.end !== s.end || q.timezone !== s.timezone)
		patch.quietHours = q;
	return patch;
}

/** Why the draft cannot be saved yet, or null. */
export function draftProblem(draft: SettingsDraft): "kinds" | "countries" | "max" | null {
	if (draft.kinds.length === 0) return "kinds";
	if (parseCountries(draft.countries).invalid.length > 0 || parseCountries(draft.countries).codes.length > 10)
		return "countries";
	if (!Number.isInteger(draft.maxPerDay) || draft.maxPerDay < 1 || draft.maxPerDay > AUTOPILOT_MAX_PER_DAY)
		return "max";
	return null;
}

/** True when a mutation failed because the call did not come from a signed-in session (an API key or assistant). */
export function isForbidden(error: unknown): boolean {
	return (
		typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "FORBIDDEN"
	);
}

export type EmailState = "no-address" | "off-here" | "review-mode" | "opted-out" | "on";

/** What email can honestly do for instant alerts for this person, here. The in-app notice is shown in every case. */
export function emailState(preference: {
	enabled: boolean;
	mode: "off" | "outbox" | "smtp";
	emailVerified: boolean;
}): EmailState {
	if (!preference.emailVerified) return "no-address";
	if (preference.mode === "off") return "off-here";
	if (preference.mode === "outbox") return "review-mode";
	return preference.enabled ? "on" : "opted-out";
}
