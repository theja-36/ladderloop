import { describe, expect, it } from "vite-plus/test";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { linkedInProfileUrl, PROFILE_LIMITS, profileText } from "./profile-text";

const words = { skills: "Skills:", recent: "Recent work:" };

function resume() {
	const data = structuredClone(defaultResumeData);
	data.basics.headline = "Data student";
	data.summary.content = "<p>I like clear numbers.</p>";
	data.sections.experience.items.push({
		id: "job",
		hidden: false,
		company: "Northwind",
		position: "Intern",
		description: "<ul><li><p>Built dashboards.</p></li><li><p>Wrote docs.</p></li></ul>",
		roles: [],
	} as never);
	data.sections.skills.items.push({ id: "s", hidden: false, name: "SQL", keywords: [] } as never);
	return data;
}

describe("profile text from a resume", () => {
	it("uses only what the resume says", () => {
		const result = profileText(resume(), words);
		expect(result.headlines).toEqual(["Data student", "Intern | SQL"]);
		expect(result.about).toBe(
			"I like clear numbers.\n\nRecent work:\n• Intern, Northwind: Built dashboards.\n\nSkills: SQL",
		);
		expect(result.roles).toEqual([
			{
				id: "job",
				title: "Intern, Northwind",
				lines: ["Built dashboards.", "Wrote docs."],
				noNumbers: true,
				firstPerson: false,
			},
		]);
	});

	it("gives nothing for an empty resume and keeps to the limits", () => {
		expect(profileText(structuredClone(defaultResumeData), words)).toEqual({ headlines: [], about: "", roles: [] });
		const long = resume();
		long.basics.headline = "word ".repeat(100);
		expect(profileText(long, words).headlines[0]?.length).toBeLessThanOrEqual(PROFILE_LIMITS.headline);
	});

	it("accepts only a person's own profile address", () => {
		expect(linkedInProfileUrl("linkedin.com/in/ada-example/?utm=1")).toBe("https://www.linkedin.com/in/ada-example");
		expect(linkedInProfileUrl("https://uk.linkedin.com/in/ada-example")).toBe(
			"https://www.linkedin.com/in/ada-example",
		);
		for (const bad of [
			"",
			"http://linkedin.com/in/ada",
			"https://linkedin.com.evil.test/in/ada",
			"https://linkedin.com/company/northwind",
			"https://user@linkedin.com/in/ada",
		])
			expect(linkedInProfileUrl(bad)).toBeNull();
	});
});
