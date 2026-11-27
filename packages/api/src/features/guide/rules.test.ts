import type { ApplicationFacts } from "./rules";
import { describe, expect, it } from "vite-plus/test";
import { applicationFindings, findPlaceholder, mentionsCompany, setupFindings } from "./rules";

const now = new Date("2026-11-27T12:00:00Z");
const ready: ApplicationFacts = {
	status: "saved",
	company: "Northwind Ltd",
	deadline: null,
	sourceUrl: "https://example.com/role",
	postingText: "A role.",
	today: "2026-11-27",
	now,
	listing: null,
	sponsorship: [],
	alreadyApplied: false,
	fit: { missing: [] },
	resume: { text: "Built reports.", email: "a@example.com", phone: "+44 20 7946 0000" },
	letter: null,
	otherCompanies: ["Globex"],
	sponsorshipNeed: "no",
};
const rules = (facts: Partial<ApplicationFacts>) =>
	applicationFindings({ ...ready, ...facts }).map((finding) => finding.rule);

describe("readiness rules", () => {
	it("has only the answer reminder when nothing is wrong", () => {
		expect(rules({})).toEqual(["answers-yourself"]);
	});

	it("says nothing once an application has been sent", () => {
		expect(rules({ status: "applied", resume: null, deadline: "2020-01-01" })).toEqual([]);
	});

	it("separates a passed deadline from one coming up", () => {
		expect(rules({ deadline: "2026-11-26" })).toContain("deadline-passed");
		expect(rules({ deadline: "2026-11-27" })).toContain("deadline-soon");
		expect(rules({ deadline: "2026-12-04" })).toContain("deadline-soon");
		expect(rules({ deadline: "2026-12-05" })).not.toContain("deadline-soon");
	});

	it("flags a closed listing, and one not checked for two weeks", () => {
		const listing = { closed: false, lastCheckedAt: new Date("2026-11-20T00:00:00Z"), sourceLabel: "Example board" };
		expect(rules({ listing })).not.toContain("listing-stale");
		expect(rules({ listing: { ...listing, lastCheckedAt: new Date("2026-11-01T00:00:00Z") } })).toContain(
			"listing-stale",
		);
		expect(rules({ listing: { ...listing, closed: true } })).toContain("listing-closed");
	});

	it("keeps unknown sponsorship unknown, and quotes the words when there are some", () => {
		expect(rules({ sponsorshipNeed: "no" }).filter((rule) => rule.startsWith("sponsorship"))).toEqual([]);
		expect(rules({ sponsorshipNeed: "prefer-not-to-say" }).filter((rule) => rule.startsWith("sponsorship"))).toEqual(
			[],
		);
		expect(rules({ sponsorshipNeed: "yes" })).toContain("sponsorship-unknown");
		const quote = "We are unable to offer visa sponsorship.";
		const found = applicationFindings({
			...ready,
			sponsorshipNeed: "unsure",
			sponsorship: [
				{ state: "offers", quote: "Visa sponsorship is available." },
				{ state: "denies", quote },
			],
		}).find((finding) => finding.rule.startsWith("sponsorship"));
		expect(found).toMatchObject({ rule: "sponsorship-denied", detail: quote, basis: "the-posting" });
	});

	it("finds a missing email as a mistake and a missing phone as a note", () => {
		const of = (email: string, phone: string) =>
			applicationFindings({ ...ready, resume: { text: "", email, phone } }).find(
				(finding) => finding.rule === "resume-contact-missing",
			);
		expect(of("", "1")).toMatchObject({ level: "fix", detail: "email" });
		expect(of("a@example.com", "")).toMatchObject({ level: "note", detail: "phone" });
		expect(of("a@example.com", "1")).toBeUndefined();
	});

	it("finds unfilled slots without flagging ordinary brackets or words", () => {
		for (const text of ["Dear [Hiring Manager Name],", "Grew sales by [X]%", "[insert metric]", "Lorem ipsum", "TODO"])
			expect(findPlaceholder(text), text).not.toBeNull();
		for (const text of [
			"Built a todo app",
			"Spreadsheets [Excel]",
			"Redux [toolkit]",
			"Arrays use x[i]",
			"Namespaces [kubernetes]",
		])
			expect(findPlaceholder(text), text).toBeNull();
	});

	it("catches a letter that names another employer instead of this one", () => {
		const letter = { text: "I would love to join Globex." };
		expect(rules({ letter })).toContain("letter-other-company");
		// Naming both is ordinary (an earlier employer, a client), so it is left alone.
		expect(rules({ letter: { text: "After Globex, I want to join Northwind." } })).not.toContain(
			"letter-other-company",
		);
		expect(rules({ letter: { text: "I want this role." } })).toContain("letter-company-missing");
	});

	it("matches company names as whole words, ignoring legal endings", () => {
		expect(mentionsCompany("Joining Northwind would", "Northwind Ltd")).toBe(true);
		expect(mentionsCompany("Joining Northwinds would", "Northwind")).toBe(false);
		expect(mentionsCompany("I like C++ at Acme (UK).", "Acme (UK)")).toBe(true);
		expect(mentionsCompany("I joined EY last year", "EY")).toBe(true);
		expect(mentionsCompany("hey, ey", "EY")).toBe(false);
	});

	it("explains gaps from the saved fit check and orders mistakes first", () => {
		const findings = applicationFindings({
			...ready,
			resume: null,
			fit: { missing: ["SQL", "Five years", "Dashboards", "Python"] },
		});
		expect(findings.find((finding) => finding.rule === "fit-gaps")?.detail).toBe("SQL · Five years · Dashboards");
		expect(findings[0]).toMatchObject({ rule: "resume-missing", level: "fix" });
		expect(findings.at(-1)?.level).toBe("note");
	});

	it("asks for a fit check only when there is posting text to check against", () => {
		expect(rules({ fit: null })).toContain("fit-not-checked");
		expect(rules({ fit: null, postingText: "  " })).toEqual(["posting-text-missing", "answers-yourself"]);
	});

	it("suggests setting up in order", () => {
		const of = (facts: Parameters<typeof setupFindings>[0]) => setupFindings(facts).map((finding) => finding.rule);
		expect(of({ setupDone: false, hasResume: false, hasSavedSearch: false, hasApplication: false })).toEqual([
			"setup-incomplete",
			"no-resume",
			"no-application",
		]);
		expect(of({ setupDone: true, hasResume: true, hasSavedSearch: false, hasApplication: true })).toEqual([
			"no-saved-search",
		]);
		expect(of({ setupDone: true, hasResume: true, hasSavedSearch: true, hasApplication: true })).toEqual([]);
	});
});
