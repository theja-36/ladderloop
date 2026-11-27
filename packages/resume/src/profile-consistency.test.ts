import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { describe, expect, it } from "vite-plus/test";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { PROFILE_CONSISTENCY_RUBRIC, compareResumeWithProfile, normalizeParty } from "./profile-consistency";

type Job = { company: string; position?: string; period?: string; hidden?: boolean };
type School = { school: string; degree?: string; area?: string; period?: string };

function build({
	name = "Sample Person",
	headline = "",
	jobs = [] as Job[],
	schools = [] as School[],
	skills = [] as string[],
}): ResumeData {
	const data = structuredClone(defaultResumeData);
	data.basics.name = name;
	data.basics.headline = headline;
	data.sections.experience.items = jobs.map((job, index) => ({
		id: `job-${index}`,
		hidden: job.hidden ?? false,
		company: job.company,
		position: job.position ?? "",
		location: "",
		period: job.period ?? "",
		website: { url: "", label: "", inlineLink: false },
		description: "",
		roles: [],
	})) as never;
	data.sections.education.items = schools.map((school, index) => ({
		id: `school-${index}`,
		hidden: false,
		school: school.school,
		degree: school.degree ?? "",
		area: school.area ?? "",
		grade: "",
		location: "",
		period: school.period ?? "",
		website: { url: "", label: "", inlineLink: false },
		description: "",
	})) as never;
	data.sections.skills.items = skills.map((skill, index) => ({
		id: `skill-${index}`,
		hidden: false,
		icon: "",
		iconColor: "",
		name: skill,
		proficiency: "",
		level: 0,
		keywords: [],
	})) as never;
	return data;
}

describe("resume and LinkedIn profile consistency", () => {
	it("reports nothing when the two agree, and says what it counted", () => {
		const resume = build({
			jobs: [{ company: "Quillfield Labs", position: "Data Analyst", period: "Jan 2022 - Mar 2024" }],
			schools: [{ school: "Eastmoor University", degree: "BSc", area: "Statistics", period: "2018 - 2021" }],
			skills: ["SQL"],
		});
		const profile = build({
			jobs: [{ company: "Quillfield Labs, Inc.", position: "Data Analyst", period: "Jan 2022 - Mar 2024" }],
			schools: [{ school: "Eastmoor University", degree: "BSc", area: "Statistics", period: "2018 - 2021" }],
			skills: ["sql"],
		});
		const report = compareResumeWithProfile(resume, profile, "linkedin-export");
		expect(report.findings).toEqual([]);
		expect(report.agreed).toEqual({ experience: 1, education: 1 });
		expect(report.rubric).toEqual(PROFILE_CONSISTENCY_RUBRIC);
	});

	it("flags a different title, a different start date and a current-versus-ended mismatch, each as a difference", () => {
		const resume = build({
			jobs: [
				{ company: "Quillfield Labs", position: "Senior Data Analyst", period: "Jan 2022 - Mar 2024" },
				{ company: "Northbank Health", position: "Analyst", period: "Apr 2024 - Present" },
			],
		});
		const profile = build({
			jobs: [
				{ company: "Quillfield Labs", position: "Data Analyst", period: "Mar 2022 - Mar 2024" },
				{ company: "Northbank Health", position: "Analyst", period: "Apr 2024 - Oct 2025" },
			],
		});
		const { findings } = compareResumeWithProfile(resume, profile, "linkedin-export");
		expect(findings.map((f) => [f.subject, f.kind])).toEqual([
			["Quillfield Labs", "differs"],
			["Northbank Health", "differs"],
		]);
		expect(findings[0]?.detail).toContain("job titles differ");
		expect(findings[0]?.detail).toContain("start dates differ");
		expect(findings[1]?.detail).toContain("resume says this is current");
		// Neutral: never claims which side is right or that anything is wrong with the person.
		for (const finding of findings)
			expect(finding.detail.toLowerCase()).not.toMatch(/lying|fraud|false|fabricat|wrong/);
	});

	it("lists employers present on only one side without saying one is a mistake", () => {
		const report = compareResumeWithProfile(
			build({ jobs: [{ company: "Only Resume Co", position: "Intern", period: "2020" }] }),
			build({ jobs: [{ company: "Only Profile Co", position: "Tutor", period: "2021" }] }),
			"linkedin-export",
		);
		expect(report.findings.map((f) => [f.subject, f.kind])).toEqual([
			["Only Resume Co", "only-on-resume"],
			["Only Profile Co", "only-on-profile"],
		]);
		expect(report.findings[0]?.detail).toContain("can be deliberate");
	});

	it("treats a year and a month in that year as the same, but a different year as different", () => {
		const same = compareResumeWithProfile(
			build({ jobs: [{ company: "Acme", position: "Dev", period: "2020 - 2022" }] }),
			build({ jobs: [{ company: "Acme", position: "Dev", period: "Mar 2020 - Jun 2022" }] }),
			"linkedin-export",
		);
		expect(same.findings).toEqual([]);
		const different = compareResumeWithProfile(
			build({ jobs: [{ company: "Acme", position: "Dev", period: "2020 - 2022" }] }),
			build({ jobs: [{ company: "Acme", position: "Dev", period: "2021 - 2022" }] }),
			"linkedin-export",
		);
		expect(different.findings).toHaveLength(1);
	});

	it("does not compare dates it cannot read, and says so instead of reporting agreement or a difference", () => {
		const report = compareResumeWithProfile(
			build({ jobs: [{ company: "Acme", position: "Dev", period: "sometime back then" }] }),
			build({ jobs: [{ company: "Acme", position: "Dev", period: "Mar 2020 - Jun 2022" }] }),
			"linkedin-export",
		);
		expect(report.findings).toEqual([]);
		expect(report.notCompared.join(" ")).toContain("could not be read");
	});

	it("leaves hidden resume entries out and says how many", () => {
		const report = compareResumeWithProfile(
			build({ jobs: [{ company: "Secret Co", position: "Dev", period: "2020", hidden: true }] }),
			build({ jobs: [] }),
			"linkedin-export",
		);
		expect(report.findings).toEqual([]);
		expect(report.notCompared).toEqual(["1 hidden experience entry on the resume"]);
	});

	it("keeps skills to one note per side, with wording that never tells the person to add a skill they may not have", () => {
		const report = compareResumeWithProfile(
			build({ skills: ["SQL", "Python"] }),
			build({ skills: ["SQL", "Kubernetes", "Terraform"] }),
			"linkedin-export",
		);
		const skills = report.findings.filter((f) => f.area === "skills");
		expect(skills).toHaveLength(2);
		expect(skills.find((f) => f.kind === "only-on-profile")?.profile).toBe("Kubernetes, Terraform");
		expect(skills.find((f) => f.kind === "only-on-profile")?.detail).toContain("only if it is true");
		expect(skills.find((f) => f.kind === "only-on-resume")?.resume).toBe("Python");
	});

	it("flags education differences and treats the headline as a note, not a conflict", () => {
		const report = compareResumeWithProfile(
			build({
				headline: "Data analyst",
				schools: [{ school: "Eastmoor University", degree: "BSc", area: "Statistics", period: "2018 - 2021" }],
			}),
			build({
				headline: "Aspiring analyst",
				schools: [{ school: "Eastmoor University", degree: "MA", area: "Economics", period: "2018 - 2021" }],
			}),
			"linkedin-export",
		);
		expect(report.findings.find((f) => f.area === "education")?.kind).toBe("differs");
		expect(report.findings.find((f) => f.area === "headline")?.kind).toBe("note");
	});

	it("warns that pasted text is read approximately", () => {
		const report = compareResumeWithProfile(build({}), build({}), "pasted-text");
		expect(report.notCompared.join(" ")).toContain("read approximately");
		expect(report.limits.join(" ")).toContain("does not read LinkedIn");
	});

	it("normalises names without treating different employers as the same", () => {
		expect(normalizeParty("Quillfield Labs, Inc.")).toBe(normalizeParty("quillfield labs"));
		expect(normalizeParty("Café Ünder & Co")).toBe("cafe under and");
		expect(normalizeParty("Northbank Health")).not.toBe(normalizeParty("Northbank Holdings"));
	});
});
