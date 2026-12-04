import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { describe, expect, it } from "vite-plus/test";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { createEntry } from "./entries";
import { passesThresholds, tailorForJob } from "./job-tailor";

// Synthetic persona and posting.
function resume(): ResumeData {
	const data = structuredClone(defaultResumeData);
	data.basics.name = "Avery Example";
	data.basics.email = "avery@example.test";
	data.basics.headline = "Data analyst";
	const job = { ...createEntry("experience"), id: "e1" } as ResumeData["sections"]["experience"]["items"][number];
	data.sections.experience.items.push({
		...job,
		company: "Fictional Harbour",
		position: "Junior Data Analyst",
		period: "2024 - 2025",
		description: "<p>Built weekly reports in Excel for the sales team.</p>",
	});
	return data;
}

const POSTING = `Junior Data Analyst at Northwind.
Requirements
- SQL and Python for analysis
- Tableau dashboards
- Excel reporting`;

let n = 0;
const newId = () => `new-${++n}`;

describe("tailorForJob", () => {
	it("adds only posting skills the person confirmed and asks about the rest", () => {
		const result = tailorForJob({
			resume: resume(),
			jobDescription: POSTING,
			confirmedSkills: ["sql"],
			company: "Northwind",
			role: "Junior Data Analyst",
			newId,
		});
		expect(result.added).toEqual(["sql"]);
		expect(result.resume.sections.skills.items.map((item) => item.name)).toContain("sql");
		expect(result.toAsk.map((term) => term.toLowerCase())).toContain("python");
		expect(result.toAsk.map((term) => term.toLowerCase())).not.toContain("sql");
		expect(result.match.after).toBeGreaterThan(result.match.before);
	});

	it("adds the person's own wording when a confirmed skill is part of a longer posting term", () => {
		const result = tailorForJob({ resume: resume(), jobDescription: POSTING, confirmedSkills: ["Tableau"], newId });
		expect(result.added).toEqual(["Tableau"]);
	});

	it("changes nothing when no confirmed skill is missing, and never edits the original", () => {
		const original = resume();
		const before = JSON.stringify(original);
		const result = tailorForJob({ resume: original, jobDescription: POSTING, confirmedSkills: [], newId });
		expect(result.added).toEqual([]);
		expect(result.resume.sections.skills.items).toHaveLength(original.sections.skills.items.length);
		expect(result.match.after).toBe(result.match.before);
		expect(JSON.stringify(original)).toBe(before);
	});

	it("gives the same scores for the same input", () => {
		const a = tailorForJob({ resume: resume(), jobDescription: POSTING, confirmedSkills: ["SQL"], newId: () => "x" });
		const b = tailorForJob({ resume: resume(), jobDescription: POSTING, confirmedSkills: ["SQL"], newId: () => "x" });
		expect(a.match).toEqual(b.match);
		expect(a.format).toBe(b.format);
		expect(a.format).toBeGreaterThanOrEqual(0);
		expect(a.format).toBeLessThanOrEqual(100);
	});

	it("passes only when both scores reach their thresholds", () => {
		expect(passesThresholds({ match: 70, format: 90 }, { minMatch: 70, minFormat: 80 })).toBe(true);
		expect(passesThresholds({ match: 69, format: 90 }, { minMatch: 70, minFormat: 80 })).toBe(false);
		expect(passesThresholds({ match: 90, format: 79 }, { minMatch: 70, minFormat: 80 })).toBe(false);
	});
});
