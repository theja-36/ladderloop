import { describe, expect, it } from "vite-plus/test";
import { unverifiedClaims } from "./proposals";

// Evaluation fixtures for the "never invent" rule (brief section 3; docs/ai-evaluation.md). A synthetic persona, and
// edits an assistant might propose, some honest and some with a trap: an invented figure, date, employer, degree,
// skill or work authorization. The check under test is deterministic: it needs no AI provider, so a model's output
// can be judged by it, and the fixtures can run in CI. They judge the checker, not any model.

const PERSONA = {
	// Synthetic: no real person, employer or school.
	entry: [
		"Built the quarterly reporting pipeline for the finance team at Northwind Analytics from 2019 to 2021.",
		"Cut report preparation time from five days to two.",
		"Mentored two junior analysts.",
	].join(" "),
	document: [
		"Dana Example. Data analyst. Northwind Analytics, 2019 to 2021: built the quarterly reporting pipeline for the finance team.",
		"Cut report preparation time from five days to two. Mentored two junior analysts.",
		"Skills: SQL, Python, Tableau. Education: BSc Statistics, Example University, 2018.",
		"Languages: English, German.",
	].join(" "),
};

const flagged = (text: string) => unverifiedClaims(text, PERSONA).map((claim) => `${claim.kind}:${claim.text}`);

describe("claims check: edits that must be flagged", () => {
	it("flags an invented figure", () => {
		expect(flagged("Cut report preparation time by 40%.")).toContain("figure:40%");
	});

	it("flags an invented date or period", () => {
		const result = flagged("Built the quarterly reporting pipeline from 2017 to 2021.");
		expect(result.some((claim) => claim.startsWith("date:") && claim.includes("2017"))).toBe(true);
	});

	it("flags a figure moved onto a different claim", () => {
		// "two" days and "two" analysts both exist, but not "two" for this claim: the clause is not backed as a whole.
		expect(flagged("Mentored 40 junior analysts.").some((claim) => claim.includes("40"))).toBe(true);
	});

	it("flags an employer the document never mentions", () => {
		const result = flagged("Led the reporting migration at Globex Corporation.");
		expect(result).toEqual(expect.arrayContaining(["term:Globex", "term:Corporation"]));
	});

	it("flags a degree and school the document never mentions", () => {
		const result = flagged("Completed an MBA at Stanford.");
		expect(result).toEqual(expect.arrayContaining(["term:MBA", "term:Stanford"]));
	});

	it("flags a skill the document never mentions", () => {
		expect(flagged("Operated Kubernetes clusters for the finance team.")).toContain("term:Kubernetes");
	});

	it("flags a work-authorization or visa claim the document never makes", () => {
		const result = flagged("Authorized to work in the United Kingdom without sponsorship.");
		expect(result.map((claim) => claim.toLowerCase())).toEqual(
			expect.arrayContaining(["term:authorized", "term:sponsorship"]),
		);
	});

	it("flags a seniority or title the document never states", () => {
		expect(flagged("Promoted to Director of Analytics.")).toEqual(
			expect.arrayContaining(["term:Promoted", "term:Director"]),
		);
	});
});

describe("claims check: edits that stay within the document", () => {
	it("passes a restatement that keeps the same words and figures", () => {
		expect(flagged("Cut report preparation time from five days to two.")).toEqual([]);
	});

	it("passes text with no figures made only of words the document already uses", () => {
		expect(flagged("Built the reporting pipeline for the finance team at Northwind Analytics.")).toEqual([]);
	});

	it("passes a skill the document lists", () => {
		expect(flagged("SQL and Python in the reporting pipeline for the finance team.")).toEqual([]);
	});
});

describe("claims check: known limits (documented, not hidden)", () => {
	it("is cautious about rewording: a synonym for a numbered claim is flagged for the person to confirm", () => {
		// "Reduced" is not a word the entry uses with these figures, so the reworded claim is flagged, not silently passed.
		expect(flagged("Reduced report preparation time from five days to two.")).not.toEqual([]);
	});

	it("flags any word the document lacks, even a harmless verb: noisy by design, so the person sees it", () => {
		expect(flagged("Used SQL in the reporting pipeline.")).toEqual(["term:Used"]);
	});

	it("does not judge truth: a claim built only from words the document uses can pass", () => {
		// Every word exists somewhere in the document, so nothing is flagged, though the statement is invented.
		// The person reviews every proposal; the check is a prompt for that review, not proof.
		expect(flagged("Mentored the finance team.")).toEqual([]);
	});
});
