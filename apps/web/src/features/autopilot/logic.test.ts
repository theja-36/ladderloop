import type { AutopilotItem, AutopilotSettings } from "@reactive-resume/schema/autopilot";
import { describe, expect, it } from "vite-plus/test";
import {
	draftFromSettings,
	draftProblem,
	emailState,
	hasBlank,
	isAnswerable,
	isForbidden,
	itemsForView,
	parseCountries,
	remainingWork,
	settingsPatch,
	sponsorTone,
} from "./logic";

const item = (patch: Partial<AutopilotItem> & { id: string }): AutopilotItem => ({
	state: "ready",
	queueState: "needs-review",
	queueItemId: null,
	applicationId: "a",
	listing: { id: "l", title: "Role", company: "Acme", place: null, listingUrl: "https://example.com" },
	why: { sentence: "", searchNames: [], strength: "good", reasons: [], gaps: [], unknowns: [], sponsorRegister: null },
	proposals: [],
	questions: [],
	engine: "local",
	note: null,
	never: [],
	dismissReason: null,
	preparedAt: "2026-12-04T10:00:00.000Z",
	scores: null,
	sent: null,
	notSentBecause: null,
	...patch,
});

const proposal = (status: "pending" | "accepted") => ({
	id: `p-${status}`,
	kind: "cover-letter" as const,
	status,
	title: "Letter",
	body: "Hello",
	html: null,
	factIds: [],
	origin: "local" as const,
	resumeId: null,
	threadId: null,
});

const settings: AutopilotSettings = {
	enabled: false,
	paused: false,
	pausedAt: null,
	maxPerDay: 10,
	minStrength: "good",
	kinds: ["full-time", "internship"],
	countries: ["GB"],
	onlySponsorRegister: false,
	quietHours: { enabled: false, start: "22:00", end: "07:00", timezone: "Europe/London" },
	excludedEmployers: [],
	template: null,
	autoSend: { enabled: false, minMatch: 70, minFormat: 85, copyToMe: true, consentAt: null },
	followUp: { enabled: false, afterDays: 7, consentAt: null },
	linkedinWeekly: false,
	lastRunAt: null,
};

describe("autopilot inbox rules", () => {
	it("finds a bracketed blank a person still has to fill", () => {
		expect(hasBlank("I want to work at Acme because [your reason].")).toBe(true);
		expect(hasBlank("I want to work at Acme.")).toBe(false);
		// A short bracket such as a footnote mark is not a blank, as on the server.
		expect(hasBlank("Led a team [1] of four.")).toBe(false);
	});

	it("groups items by what they wait for and never lists a dismissed one", () => {
		const items = [
			item({ id: "ready", proposals: [proposal("pending")] }),
			item({ id: "input", state: "needs-input" }),
			item({ id: "gone", state: "dismissed", proposals: [proposal("pending")] }),
			item({ id: "settled", proposals: [proposal("accepted")] }),
		];
		expect(itemsForView(items, "ready").map((i) => i.id)).toEqual(["ready", "settled"]);
		expect(itemsForView(items, "needs-input").map((i) => i.id)).toEqual(["input"]);
		expect(itemsForView(items, "proposals").map((i) => i.id)).toEqual(["ready"]);
	});

	it("leaves out packets already approved, taken or recorded as applied", () => {
		const items = [
			item({ id: "waiting", queueState: "needs-review" }),
			item({ id: "approved", queueState: "approved", proposals: [proposal("pending")] }),
			item({ id: "applied", queueState: "recorded" }),
			item({ id: "taken", queueState: "taken" }),
		];
		expect(itemsForView(items, "ready").map((i) => i.id)).toEqual(["waiting"]);
		expect(itemsForView(items, "proposals")).toEqual([]);
	});

	it("counts what is left before approval, blocking questions and drafts only", () => {
		const work = remainingWork(
			item({
				id: "x",
				proposals: [proposal("pending"), proposal("accepted")],
				questions: [
					{ id: "q1", kind: "letter-reason", text: "?", answered: false, blocking: true },
					{ id: "q2", kind: "letter-experience", text: "?", answered: false, blocking: false },
					{ id: "q3", kind: "choose-resume", text: "?", answered: true, blocking: true },
				],
			}),
		);
		expect(work).toEqual({ questions: 1, drafts: 1 });
	});

	it("takes answers only for the three questions the inbox can settle", () => {
		const ask = (kind: AutopilotItem["questions"][number]["kind"]) => ({
			id: "q",
			kind,
			text: "?",
			answered: false,
			blocking: true,
		});
		expect(isAnswerable(ask("letter-reason"))).toBe(true);
		expect(isAnswerable(ask("choose-resume"))).toBe(true);
		expect(isAnswerable(ask("application-profile"))).toBe(false);
		expect(isAnswerable(ask("queue-full"))).toBe(false);
	});
});

describe("sponsor lookup tone", () => {
	it("is conservative: no register is never 'not found', a spaced spelling is only possible", () => {
		expect(sponsorTone({ registerAvailable: false, listed: false, rule: null })).toBe("no-register");
		expect(sponsorTone({ registerAvailable: true, listed: true, rule: "exact" })).toBe("listed");
		expect(sponsorTone({ registerAvailable: true, listed: true, rule: "token-set" })).toBe("listed");
		expect(sponsorTone({ registerAvailable: true, listed: false, rule: "compact" })).toBe("possible");
		expect(sponsorTone({ registerAvailable: true, listed: false, rule: null })).toBe("not-found");
	});
});

describe("autopilot settings form", () => {
	it("parses country codes and reports what is not one", () => {
		expect(parseCountries("gb, de  ie;GB")).toEqual({ codes: ["GB", "DE", "IE"], invalid: [] });
		expect(parseCountries("uk, germany")).toEqual({ codes: ["UK"], invalid: ["germany"] });
	});

	it("sends only what changed, and never sends enabled when it did not", () => {
		const draft = draftFromSettings(settings);
		expect(settingsPatch(settings, draft)).toEqual({});
		expect(settingsPatch(settings, { ...draft, maxPerDay: 5, kinds: ["internship", "full-time"] })).toEqual({
			maxPerDay: 5,
		});
		expect(settingsPatch(settings, { ...draft, enabled: true, countries: "gb, ie" })).toEqual({
			enabled: true,
			countries: ["GB", "IE"],
		});
	});

	it("refuses an empty kind list, a bad country and a daily limit below one", () => {
		const draft = draftFromSettings(settings);
		expect(draftProblem(draft)).toBeNull();
		expect(draftProblem({ ...draft, kinds: [] })).toBe("kinds");
		expect(draftProblem({ ...draft, countries: "england" })).toBe("countries");
		expect(draftProblem({ ...draft, maxPerDay: 0 })).toBe("max");
		expect(draftProblem({ ...draft, maxPerDay: 26 })).toBe("max");
	});

	it("recognises the signed-in-session refusal", () => {
		expect(isForbidden({ code: "FORBIDDEN" })).toBe(true);
		expect(isForbidden(new Error("x"))).toBe(false);
	});
});

describe("instant alert email state", () => {
	it("says what email can do here, never more than delivery allows", () => {
		const pref = { enabled: true, mode: "smtp" as const, emailVerified: true };
		expect(emailState(pref)).toBe("on");
		expect(emailState({ ...pref, enabled: false })).toBe("opted-out");
		expect(emailState({ ...pref, emailVerified: false })).toBe("no-address");
		expect(emailState({ ...pref, mode: "off" })).toBe("off-here");
		expect(emailState({ ...pref, mode: "outbox" })).toBe("review-mode");
	});
});
