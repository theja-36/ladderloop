import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { ResumeDates } from "@reactive-resume/schema/resume/dates";
import { readLegacyDates } from "@reactive-resume/schema/resume/dates";
import { APP_NAME } from "@reactive-resume/utils/brand";

/**
 * Compares a resume with a LinkedIn profile the person gave us (an export they downloaded, or text they pasted).
 * It never reads LinkedIn and never changes either side. A difference is a question for the person, not an error:
 * we cannot know which side is right, and the product says so. Rubric id and version go with every report so a
 * change in what is compared is visible.
 */
export const PROFILE_CONSISTENCY_RUBRIC = { id: "lol-profile-consistency", version: 1 } as const;

export type ProfileSource = "linkedin-export" | "pasted-text";
export type ConsistencyArea = "name" | "headline" | "experience" | "education" | "skills";
export type ConsistencyKind = "differs" | "only-on-resume" | "only-on-profile" | "note";

export type ConsistencyFinding = {
	id: string;
	area: ConsistencyArea;
	kind: ConsistencyKind;
	/** One line naming the entry, such as the employer. */
	subject: string;
	/** What the resume says and what the profile says, quoted from each side. Null when a side says nothing. */
	resume: string | null;
	profile: string | null;
	/** What to check, in neutral words. */
	detail: string;
};

export type ConsistencyReport = {
	rubric: typeof PROFILE_CONSISTENCY_RUBRIC;
	source: ProfileSource;
	findings: ConsistencyFinding[];
	/** Entries that agree on everything compared. */
	agreed: { experience: number; education: number };
	/** Entries left out of the comparison and why, so a silent skip never reads as agreement. */
	notCompared: string[];
	limits: string[];
};

const LEGAL_SUFFIX =
	/\b(incorporated|inc|llc|ltd|limited|plc|gmbh|ag|corp|corporation|co|company|sa|bv|pty|oy|ab)\b\.?/g;

/** Lower case, no accents, punctuation or legal suffix: "Quillfield Labs, Inc." and "quillfield labs" are one name. */
export function normalizeParty(value: string): string {
	return value
		.normalize("NFKD")
		.replaceAll(/\p{M}/gu, "")
		.toLowerCase()
		.replaceAll("&", " and ")
		.replaceAll(LEGAL_SUFFIX, " ")
		.replaceAll(/[^\p{L}\p{N}]+/gu, " ")
		.trim();
}

const tokens = (value: string) => new Set(normalizeParty(value).split(" ").filter(Boolean));

function sharedTokens(a: string, b: string): number {
	const left = tokens(a);
	const right = tokens(b);
	if (left.size === 0 || right.size === 0) return 0;
	let both = 0;
	for (const token of left) if (right.has(token)) both++;
	return both / Math.max(left.size, right.size);
}

type Span = { start: string | null; end: string | null; present: boolean; readable: boolean };

const monthIndex = (value: string | null) => {
	if (!value) return null;
	const [year, month] = value.split("-");
	return { year: Number(year), month: month ? Number(month) : null };
};

function spanOf(entry: { period: string; dates?: ResumeDates | undefined }): Span {
	const dates =
		entry.dates ?? (entry.period ? readLegacyDates(entry.period, { locale: "en-US", single: false }) : undefined);
	if (!dates || (!dates.start && !dates.end && !dates.present))
		return { start: null, end: null, present: false, readable: false };
	if (dates.raw?.trim() && !dates.start) return { start: null, end: null, present: false, readable: false };
	return { start: dates.start, end: dates.end, present: dates.present, readable: true };
}

const describeSpan = (span: Span, text: string) =>
	text.trim()
		? text.trim()
		: span.readable
			? `${span.start ?? "?"} to ${span.present ? "present" : (span.end ?? "?")}`
			: "no dates";

/** Two endpoints agree when they name the same year, and the same month if both say a month. */
function sameEndpoint(a: string | null, b: string | null): boolean {
	const left = monthIndex(a);
	const right = monthIndex(b);
	if (!left || !right) return !left && !right;
	if (left.year !== right.year) return false;
	return left.month === null || right.month === null || left.month === right.month;
}

function spansDiffer(resume: Span, profile: Span): string | null {
	if (!resume.readable || !profile.readable) return null;
	if (!sameEndpoint(resume.start, profile.start)) return "The start dates differ.";
	if (resume.present !== profile.present)
		return resume.present
			? "The resume says this is current; the profile gives an end date."
			: "The profile says this is current; the resume gives an end date.";
	if (!resume.present && !sameEndpoint(resume.end, profile.end)) return "The end dates differ.";
	return null;
}

type Visible<T> = T & { hidden: boolean };
const visible = <T extends { hidden: boolean }>(items: readonly T[]): Visible<T>[] =>
	items.filter((item) => !item.hidden) as Visible<T>[];

function pair<
	A extends { company?: string; school?: string; period: string; dates?: ResumeDates | undefined },
	B extends A,
>(resumeItems: A[], profileItems: B[], nameOf: (item: A) => string) {
	const pairs: [A, B][] = [];
	const usedProfile = new Set<number>();
	const onlyResume: A[] = [];
	for (const item of resumeItems) {
		const key = normalizeParty(nameOf(item));
		const candidates = profileItems
			.map((candidate, index) => ({ candidate, index }))
			.filter(
				({ candidate, index }) => !usedProfile.has(index) && normalizeParty(nameOf(candidate)) === key && key !== "",
			);
		if (candidates.length === 0) {
			onlyResume.push(item);
			continue;
		}
		// With several stints at one employer, take the one whose start is nearest.
		const mine = monthIndex(spanOf(item).start);
		const best =
			candidates.length === 1 || !mine
				? candidates[0]
				: candidates.reduce((nearest, current) => {
						const theirs = monthIndex(spanOf(current.candidate).start);
						const nearestTheirs = monthIndex(spanOf(nearest.candidate).start);
						const gap = (value: typeof theirs) => (value ? Math.abs(value.year - mine.year) : 99);
						return gap(theirs) < gap(nearestTheirs) ? current : nearest;
					});
		if (!best) continue;
		usedProfile.add(best.index);
		pairs.push([item, best.candidate]);
	}
	const onlyProfile = profileItems.filter((_, index) => !usedProfile.has(index));
	return { pairs, onlyResume, onlyProfile };
}

export function compareResumeWithProfile(
	resume: ResumeData,
	profile: ResumeData,
	source: ProfileSource,
): ConsistencyReport {
	const findings: ConsistencyFinding[] = [];
	const notCompared: string[] = [];
	let counter = 0;
	const add = (finding: Omit<ConsistencyFinding, "id">) => findings.push({ id: `f${++counter}`, ...finding });

	// Name and headline: shown only when both sides say something and they differ.
	if (
		resume.basics.name &&
		profile.basics.name &&
		normalizeParty(resume.basics.name) !== normalizeParty(profile.basics.name)
	)
		add({
			area: "name",
			kind: "differs",
			subject: "Name",
			resume: resume.basics.name,
			profile: profile.basics.name,
			detail:
				"The name differs. A nickname or a different spelling is fine if it is what you use; check that employers can match you across both.",
		});
	if (
		resume.basics.headline &&
		profile.basics.headline &&
		normalizeParty(resume.basics.headline) !== normalizeParty(profile.basics.headline)
	)
		add({
			area: "headline",
			kind: "note",
			subject: "Headline",
			resume: resume.basics.headline,
			profile: profile.basics.headline,
			detail: "The headlines differ. They do not have to match; check that they describe the same direction.",
		});

	// Experience.
	const resumeJobs = visible(resume.sections.experience.items).filter((item) => item.company.trim());
	const hiddenJobs = resume.sections.experience.items.length - visible(resume.sections.experience.items).length;
	if (hiddenJobs > 0)
		notCompared.push(`${hiddenJobs} hidden experience ${hiddenJobs === 1 ? "entry" : "entries"} on the resume`);
	const profileJobs = visible(profile.sections.experience.items).filter((item) => item.company.trim());
	const jobs = pair(resumeJobs, profileJobs, (item) => item.company);
	let agreedExperience = 0;
	for (const [mine, theirs] of jobs.pairs) {
		const subject = mine.company;
		const resumeSpan = spanOf(mine);
		const profileSpan = spanOf(theirs);
		if (!resumeSpan.readable || !profileSpan.readable)
			notCompared.push(
				`Dates at ${subject}: ${!resumeSpan.readable ? "the resume's" : "the profile's"} dates could not be read, so they were not compared`,
			);
		const problems: string[] = [];
		const titleKnown = mine.position.trim() && theirs.position.trim();
		if (titleKnown && sharedTokens(mine.position, theirs.position) < 1) problems.push("The job titles differ.");
		const dateProblem = spansDiffer(resumeSpan, profileSpan);
		if (dateProblem) problems.push(dateProblem);
		if (problems.length === 0) {
			agreedExperience++;
			continue;
		}
		add({
			area: "experience",
			kind: "differs",
			subject,
			resume: `${mine.position || "No title"} · ${describeSpan(resumeSpan, mine.period)}`,
			profile: `${theirs.position || "No title"} · ${describeSpan(profileSpan, theirs.period)}`,
			detail: `${problems.join(" ")} Check which is correct; an employer or a background check may compare them.`,
		});
	}
	for (const item of jobs.onlyResume)
		add({
			area: "experience",
			kind: "only-on-resume",
			subject: item.company,
			resume: `${item.position || "No title"} · ${describeSpan(spanOf(item), item.period)}`,
			profile: null,
			detail:
				"This employer is on the resume but not on the profile you gave. That can be deliberate; check it is not an oversight.",
		});
	for (const item of jobs.onlyProfile)
		add({
			area: "experience",
			kind: "only-on-profile",
			subject: item.company,
			resume: null,
			profile: `${item.position || "No title"} · ${describeSpan(spanOf(item), item.period)}`,
			detail:
				"This employer is on the profile but not on the resume. Add it to the resume only if it is relevant and accurate.",
		});

	// Education.
	const resumeSchools = visible(resume.sections.education.items).filter((item) => item.school.trim());
	const profileSchools = visible(profile.sections.education.items).filter((item) => item.school.trim());
	const schools = pair(resumeSchools, profileSchools, (item) => item.school);
	let agreedEducation = 0;
	for (const [mine, theirs] of schools.pairs) {
		const problems: string[] = [];
		const mineStudy = `${mine.degree} ${mine.area}`.trim();
		const theirStudy = `${theirs.degree} ${theirs.area}`.trim();
		if (mineStudy && theirStudy && sharedTokens(mineStudy, theirStudy) === 0)
			problems.push("The degree or field differs.");
		const dateProblem = spansDiffer(spanOf(mine), spanOf(theirs));
		if (dateProblem) problems.push(dateProblem);
		if (problems.length === 0) {
			agreedEducation++;
			continue;
		}
		add({
			area: "education",
			kind: "differs",
			subject: mine.school,
			resume: `${mineStudy || "No degree"} · ${describeSpan(spanOf(mine), mine.period)}`,
			profile: `${theirStudy || "No degree"} · ${describeSpan(spanOf(theirs), theirs.period)}`,
			detail: `${problems.join(" ")} Check which is correct.`,
		});
	}
	for (const item of schools.onlyResume)
		add({
			area: "education",
			kind: "only-on-resume",
			subject: item.school,
			resume: `${`${item.degree} ${item.area}`.trim() || "No degree"}`,
			profile: null,
			detail: "This school is on the resume but not on the profile you gave.",
		});
	for (const item of schools.onlyProfile)
		add({
			area: "education",
			kind: "only-on-profile",
			subject: item.school,
			resume: null,
			profile: `${`${item.degree} ${item.area}`.trim() || "No degree"}`,
			detail: "This school is on the profile but not on the resume.",
		});

	// Skills: one note per side, never one per skill. Skills are self-declared on both, so this is only a prompt.
	const names = (items: ReadonlyArray<{ name: string; hidden: boolean }>) =>
		new Map(
			visible(items)
				.filter((item) => item.name.trim())
				.map((item) => [normalizeParty(item.name), item.name.trim()]),
		);
	const mineSkills = names(resume.sections.skills.items);
	const theirSkills = names(profile.sections.skills.items);
	const onlyOnProfile = [...theirSkills].filter(([key]) => !mineSkills.has(key)).map(([, label]) => label);
	const onlyOnResume = [...mineSkills].filter(([key]) => !theirSkills.has(key)).map(([, label]) => label);
	if (onlyOnProfile.length > 0)
		add({
			area: "skills",
			kind: "only-on-profile",
			subject: "Skills",
			resume: null,
			profile: onlyOnProfile.slice(0, 20).join(", "),
			detail:
				"These skills are on the profile but not on the resume. Add one to the resume only if it is true and you can back it up.",
		});
	if (onlyOnResume.length > 0)
		add({
			area: "skills",
			kind: "only-on-resume",
			subject: "Skills",
			resume: onlyOnResume.slice(0, 20).join(", "),
			profile: null,
			detail: `These skills are on the resume but not on the profile. Whether to list them on LinkedIn is your choice; ${APP_NAME} cannot change your profile.`,
		});
	if (source === "pasted-text")
		notCompared.push(
			"Pasted text is read approximately; a missing or misread entry may be a reading limit, not a difference",
		);

	return {
		rubric: PROFILE_CONSISTENCY_RUBRIC,
		source,
		findings,
		agreed: { experience: agreedExperience, education: agreedEducation },
		notCompared,
		limits: [
			`Compares only what you gave us, as it was on the day you downloaded or copied it. ${APP_NAME} does not read LinkedIn and cannot tell whether your live profile has changed.`,
			"A difference is not an error and not a finding about you. We cannot know which side is right.",
			"Matches employers and schools by name. A renamed or merged employer can look like two entries.",
			"Titles are compared by the words they share, so a reworded title can show as different.",
		],
	};
}
