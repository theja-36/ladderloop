import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { lintResumeForAts } from "./ats";
import { matchJobDescription } from "./ats-pdf";
import { createEntry } from "./entries";
import { buildMarkdown } from "./markdown";

/**
 * Tailoring a resume to one job without a model, and the two scores autopilot decides on (D-083, D-084).
 *
 * The only change it makes is adding a skill the posting asks for that the person has already confirmed (a skill in
 * their Knowledge). A posting skill they have not confirmed becomes a question; it is never added on a guess. Nothing
 * is removed or reworded. The same input always gives the same output.
 *
 * - `match`: how much of the posting's weighted terms the resume text covers, 0 to 100 (rubric `lol-jd-terms`).
 * - `format`: the share of structure rules the resume passes, 0 to 100 (the editor's Check, `lintResumeForAts`).
 *
 * Neither is a prediction of what an employer or their software will do.
 */
export type JobTailorInput = {
	resume: ResumeData;
	jobDescription: string;
	/** Skills the person confirmed, in their own words. */
	confirmedSkills: readonly string[];
	company?: string | undefined;
	role?: string | undefined;
	location?: string | undefined;
	/** Ids for the new entries; fixed in tests. */
	newId?: () => string;
};

export type JobTailorResult = {
	resume: ResumeData;
	/** Confirmed skills added for this job, as the person wrote them. */
	added: string[];
	/** Skills the posting asks for that are in neither the resume nor the confirmed list: ask, never assume. */
	toAsk: string[];
	match: { before: number; after: number };
	format: number;
	/** The posting terms the tailored resume still lacks, most important first (not only skills). */
	missingTerms: string[];
};

const key = (value: string) => value.trim().toLocaleLowerCase().replaceAll(/\s+/g, " ");

const resumeText = (data: ResumeData) => buildMarkdown(data);

function score(data: ResumeData, input: JobTailorInput) {
	return matchJobDescription({
		jobDescription: input.jobDescription,
		resumeText: resumeText(data),
		company: input.company,
		role: input.role,
		location: input.location,
	});
}

const percent = (value: number) => Math.round(Math.max(0, Math.min(1, value)) * 100);

export function tailorForJob(input: JobTailorInput): JobTailorResult {
	const before = score(input.resume, input);
	const confirmed = input.confirmedSkills.map((skill) => skill.trim()).filter(Boolean);
	const missing = before.terms.filter((term) => term.resumeCount === 0);

	// A missing posting term is covered by a confirmed skill when every word of the skill is in the term:
	// "Tableau" covers "tableau dashboards". The person's own wording is what gets added.
	const words = (value: string) => key(value).split(" ");
	const covers = (skill: string, term: string) => {
		const termWords = new Set(words(term));
		return words(skill).every((word) => termWords.has(word));
	};
	const added: string[] = [];
	const toAsk: string[] = [];
	for (const term of missing) {
		const own = confirmed.find((skill) => covers(skill, term.term));
		if (own) {
			if (!added.some((skill) => key(skill) === key(own))) added.push(own);
		} else if (term.skill) toAsk.push(term.term);
	}

	const resume = structuredClone(input.resume);
	if (added.length > 0) {
		const section = resume.sections.skills;
		const present = new Set(section.items.map((item) => key(item.name)));
		for (const skill of added) {
			if (present.has(key(skill))) continue;
			const entry = createEntry("skills") as (typeof section.items)[number];
			section.items.push({ ...entry, ...(input.newId ? { id: input.newId() } : {}), name: skill });
			present.add(key(skill));
		}
		section.hidden = false;
		const pages = resume.metadata.layout.pages;
		if (!pages.some((page) => [...page.main, ...page.sidebar].includes("skills"))) {
			if (!pages[0]) pages.push({ fullWidth: false, main: [], sidebar: [] });
			pages[0]?.main.push("skills");
		}
	}

	const after = added.length > 0 ? score(resume, input) : before;
	return {
		resume,
		added,
		toAsk,
		match: { before: percent(before.weightedCoverage), after: percent(after.weightedCoverage) },
		format: lintResumeForAts(resume).score,
		missingTerms: [...after.missingTerms],
	};
}

/** Whether a prepared packet may be sent without the person looking at it again (D-084). */
export function passesThresholds(
	scores: { match: number; format: number },
	thresholds: { minMatch: number; minFormat: number },
): boolean {
	return scores.match >= thresholds.minMatch && scores.format >= thresholds.minFormat;
}
