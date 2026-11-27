import { describe, expect, it } from "vite-plus/test";
import { zipSync } from "fflate";
import { compareResumeWithProfile } from "@reactive-resume/resume/profile-consistency";
import { parseLinkedInExport } from "./linkedin";
import { parseResumeText } from "./plain-text";

const zip = (files: Record<string, string>) =>
	zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, new TextEncoder().encode(text)])));

// A synthetic export and a synthetic resume that disagree in known ways.
const exportBytes = zip({
	"Profile.csv": "First Name,Last Name,Headline,Summary,Geo Location\nSam,Example,Data analyst,,\n",
	"Positions.csv":
		"Company Name,Title,Description,Location,Started On,Finished On\nQuillfield Labs,Data Analyst,,London,Jan 2022,Mar 2024\nNorthbank Health,Junior Analyst,,Dublin,Apr 2024,\n",
	"Education.csv":
		"School Name,Start Date,End Date,Notes,Degree Name,Activities\nEastmoor University,2018,2021,,BSc Statistics,\n",
	"Skills.csv": "Name\nSQL\nKubernetes\n",
});

const resumeText = `Sam Example
Data analyst

Experience
Quillfield Labs
Senior Data Analyst
Jan 2022 - Mar 2024

Education
Eastmoor University
BSc Statistics
2018 - 2021

`;

describe("a real LinkedIn export compared with a resume", () => {
	it("reads the export with the importer and reports the differences we planted, and nothing more", () => {
		const resume = parseResumeText(resumeText);
		// The text reader keeps bare skill lines elsewhere, so the resume's skills are set directly.
		resume.sections.skills.items = ["SQL", "Python"].map((name, index) => ({
			id: `s${index}`,
			hidden: false,
			icon: "",
			iconColor: "",
			name,
			proficiency: "",
			level: 0,
			keywords: [],
		})) as never;
		const report = compareResumeWithProfile(resume, parseLinkedInExport(exportBytes), "linkedin-export");
		const byKey = report.findings.map((f) => `${f.area}:${f.kind}:${f.subject}`);
		expect(byKey).toContain("experience:differs:Quillfield Labs");
		expect(byKey).toContain("experience:only-on-profile:Northbank Health");
		expect(byKey).toContain("skills:only-on-profile:Skills");
		expect(byKey).toContain("skills:only-on-resume:Skills");
		expect(byKey.some((key) => key.startsWith("education"))).toBe(false);
		expect(report.agreed.education).toBe(1);
		const title = report.findings.find((f) => f.subject === "Quillfield Labs");
		expect(title?.detail).toContain("job titles differ");
		expect(title?.detail).not.toContain("dates differ");
	});
});
