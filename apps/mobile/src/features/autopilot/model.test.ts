import type { AutopilotItem } from "@reactive-resume/schema/autopilot";
import { autopilotSummary, dismissReasons, notSentText, questionIsAnswerable, runMessage, stateOf } from "./model";
import { autopilotGroups } from "@/data/autopilot";

const item = (values: Partial<AutopilotItem>): AutopilotItem =>
	({
		id: "i",
		state: "ready",
		queueState: "needs-review",
		queueItemId: null,
		applicationId: null,
		listing: { id: "l", title: "Analyst", company: "Northwind", place: null, listingUrl: "https://example.test" },
		why: {
			sentence: "",
			searchNames: [],
			strength: "good",
			reasons: [],
			gaps: [],
			unknowns: [],
			sponsorRegister: null,
		},
		proposals: [],
		questions: [],
		engine: "local",
		note: null,
		never: [],
		dismissReason: null,
		preparedAt: "2026-12-04T10:00:00.000Z",
		...values,
	}) as AutopilotItem;

it("reads on, paused and off from the counts", () => {
	expect(stateOf({ enabled: false, paused: false })).toBe("off");
	expect(stateOf({ enabled: true, paused: true })).toBe("paused");
	expect(stateOf({ enabled: true, paused: false })).toBe("on");
});

it("groups the inbox like the web: finished packets leave it", () => {
	const groups = autopilotGroups([
		item({ id: "waiting" }),
		item({ id: "approved", queueState: "approved" }),
		item({ id: "applied", queueState: "recorded" }),
		item({ id: "asking", state: "needs-input", queueState: null }),
		item({ id: "gone", state: "dismissed" }),
	]);
	expect(groups.ready.map((entry) => entry.id)).toEqual(["waiting"]);
	expect(groups.needsInput.map((entry) => entry.id)).toEqual(["asking"]);
});

it("says what is waiting and never claims anything was sent", () => {
	const counts = {
		enabled: true,
		paused: false,
		ready: 2,
		needsInput: 1,
		proposalsPending: 0,
		preparedToday: 3,
		maxPerDay: 10,
		remainingToday: 7,
		lastRunAt: null,
	};
	expect(autopilotSummary(counts)).toBe("3 waiting for you · 7 of 10 left today");
	expect(autopilotSummary({ ...counts, enabled: false })).toBe("Nothing is being prepared.");
	expect(runMessage({ status: "ran", reason: null, prepared: 2, needsInput: 1, considered: 9 })).toContain(
		"Nothing has been sent",
	);
	expect(runMessage({ status: "skipped", reason: "paused", prepared: 0, needsInput: 0, considered: 0 })).toBe(
		"Autopilot is paused.",
	);
});

it("takes answers only to the letter questions, and offers every dismiss reason", () => {
	const question = (kind: AutopilotItem["questions"][number]["kind"]) => ({
		id: "q",
		kind,
		text: "",
		answered: false,
		blocking: true,
	});
	expect(questionIsAnswerable(question("letter-reason"))).toBe(true);
	expect(questionIsAnswerable(question("skill-confirm"))).toBe(true);
	expect(questionIsAnswerable(question("application-profile"))).toBe(false);
	expect(dismissReasons().map((reason) => reason.value)).toEqual([
		"not-my-field",
		"wrong-level",
		"wrong-place",
		"employer",
		"pay",
		"other",
	]);
});

it("explains why a packet was not sent for the person", () => {
	expect(notSentText("not-by-email")).toContain("on its own page");
	expect(notSentText("scores")).toContain("below what you set");
	expect(notSentText("something-new")).toBe("it needs your review.");
});
