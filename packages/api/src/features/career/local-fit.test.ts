import { describe, expect, it } from "vite-plus/test";
import { checkRequirements, postingRequirements, resumeLines } from "./local-fit";

// Synthetic posting and person. These are the evaluation fixtures for the word-match check.
const posting = [
	"Graduate Data Analyst — Northwind (Leeds)",
	"",
	"About us",
	"Northwind makes reporting tools used across retail.",
	"",
	"What you'll need",
	"- Experience writing SQL queries against PostgreSQL",
	"- Python for data cleaning",
	"- Familiarity with Kubernetes deployments",
	"- A can-do attitude",
	"",
	"What we offer",
	"- Salary £28,000 and a learning budget",
].join("\n");

const context = { company: "Northwind", role: "Graduate Data Analyst", location: "Leeds" };

describe("posting requirements", () => {
	it("takes the asking section and leaves out the company blurb and the offer", () => {
		expect(postingRequirements(posting)).toEqual([
			"Experience writing SQL queries against PostgreSQL",
			"Python for data cleaning",
			"Familiarity with Kubernetes deployments",
			"A can-do attitude",
		]);
	});

	it("falls back to lines that read like a demand when there is no heading", () => {
		expect(postingRequirements("We are a small team. You must have SQL experience. Lunch is on Fridays.")).toEqual([
			"You must have SQL experience.",
		]);
		expect(postingRequirements("Join us!")).toEqual([]);
	});

	it("reads resume markdown as plain claims", () => {
		expect(resumeLines("# Avery\n- **Built** [a dashboard](https://example.test)\n")).toEqual([
			"Avery",
			"Built a dashboard",
		]);
	});
});

describe("word-match requirement check", () => {
	const evidence = [
		{ text: "Wrote SQL queries for a PostgreSQL course database", factId: "f1" },
		{ text: "Cleaned survey data in pandas" },
	];
	const result = checkRequirements(postingRequirements(posting), evidence, context);
	const byText = (start: string) => result.requirements.find((requirement) => requirement.text.startsWith(start));

	it("marks what the person's own words cover, and quotes them", () => {
		expect(byText("Experience writing SQL")).toMatchObject({
			status: "supported",
			evidence: "Wrote SQL queries for a PostgreSQL course database",
			factIds: ["f1"],
		});
	});

	it("says missing only when no term is found, and names the skill", () => {
		expect(byText("Familiarity with Kubernetes")).toMatchObject({ status: "missing", evidence: "", factIds: [] });
		expect(byText("Familiarity with Kubernetes")?.missingTerms).toContain("kubernetes");
		expect(byText("Python for data")?.missingTerms).toContain("python");
		expect(byText("Python for data")?.status).not.toBe("supported");
	});

	it("never marks a line with nothing checkable as missing", () => {
		expect(result.unchecked).toContain("A can-do attitude");
		expect(byText("A can-do")).toBeUndefined();
	});

	it("with no evidence at all, claims nothing", () => {
		const empty = checkRequirements(postingRequirements(posting), [], context);
		expect(empty.requirements.every((requirement) => requirement.status === "missing")).toBe(true);
		expect(empty.requirements.every((requirement) => requirement.evidence === "")).toBe(true);
	});
});
