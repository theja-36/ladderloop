import type { CareerStageHint, CoachContext, LinkedInProfile, LinkedInScores, LinkedInSection } from "./linkedin-coach";
import type { ConsistencyFinding, ConsistencyReport } from "./profile-consistency";
import type { UnsupportedClaim } from "./proposals";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { marketResumeProfileFor } from "@reactive-resume/schema/resume/market-profile";
import {
	LINKEDIN_LIMITS,
	emptyLinkedInProfile,
	entryLabel,
	figuresIn,
	htmlLines,
	linkedInHandle,
	resumeTextOf,
} from "./linkedin-coach";
import { mentions } from "./linkedin-keywords";
import { normalizeParty } from "./profile-consistency";
import { unverifiedClaims } from "./proposals";

/**
 * LinkedIn coach, plans (D-078): proposals, consistency fixes, template facts, market notes and the weekly list. Nothing
 * here invents an employer, date, figure, skill or credential: every proposal is built from the person's own resume or
 * profile, and a missing figure is a question for the person. Nothing is applied; the person copies text across
 * themselves. Messages are codes with parameters so the app can word them in the person's language.
 */

const lines = htmlLines;

type ResumeJob = ResumeData["sections"]["experience"]["items"][number];

const jobTitle = (job: ResumeJob) => job.position.trim() || job.roles[0]?.position.trim() || "";
const jobLines = (job: ResumeJob): string[] => [
	...lines(job.description),
	...job.roles.flatMap((role) => lines(role.description)),
];

/** A LinkedIn-shaped profile from a resume-shaped read of an export or pasted text. Self-reported fields stay empty. */
export function profileFromResumeData(data: ResumeData): LinkedInProfile {
	const base = emptyLinkedInProfile();
	const link = data.sections.profiles.items.find((item) => /linkedin/i.test(`${item.network} ${item.website.url}`));
	return {
		...base,
		headline: data.basics.headline.trim(),
		about: lines(data.summary.content).join("\n\n"),
		location: data.basics.location.trim(),
		customUrl: linkedInHandle(link?.website.url ?? "") ? (link?.website.url ?? "") : "",
		experience: data.sections.experience.items
			.filter((item) => !item.hidden)
			.map((item) => ({
				id: item.id,
				title: jobTitle(item),
				company: item.company.trim(),
				period: item.period.trim(),
				description: jobLines(item).join("\n"),
			})),
		skills: data.sections.skills.items
			.filter((item) => !item.hidden)
			.map((item) => item.name.trim())
			.filter(Boolean),
		education: data.sections.education.items
			.filter((item) => !item.hidden)
			.map((item) => ({
				id: item.id,
				school: item.school.trim(),
				degree: [item.degree, item.area]
					.map((part) => part.trim())
					.filter(Boolean)
					.join(", "),
				description: lines(item.description).join("\n"),
			})),
	};
}

/**
 * The edited LinkedIn text as resume-shaped data, so it can be compared with a resume. Only what the comparison reads
 * is filled: headline, jobs, schools and skills. Dates stay as the period text the person sees.
 */
export function profileToResumeData(profile: LinkedInProfile): ResumeData {
	const data = structuredClone(defaultResumeData);
	const website = { url: "", label: "", inlineLink: false };
	data.basics.headline = profile.headline.trim();
	data.basics.location = profile.location.trim();
	data.sections.experience.items = profile.experience.map((entry) => ({
		id: entry.id,
		hidden: false,
		company: entry.company,
		position: entry.title,
		location: "",
		period: entry.period,
		website,
		description: "",
		roles: [],
	})) as never;
	data.sections.education.items = profile.education.map((entry) => ({
		id: entry.id,
		hidden: false,
		school: entry.school,
		degree: entry.degree,
		area: "",
		grade: "",
		location: "",
		period: "",
		website,
		description: "",
	})) as never;
	data.sections.skills.items = profile.skills.map((name, index) => ({
		id: `skill-${index}`,
		hidden: false,
		icon: "",
		iconColor: "",
		name,
		proficiency: "",
		level: 0,
		keywords: [],
	})) as never;
	return data;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rewrite proposals

export type ProposalWhy =
	| "headline.fromResume"
	| "headline.student"
	| "headline.target"
	| "about.fromResume"
	| "experience.fromResume"
	| "skills.fromResume"
	| "skills.listing"
	| "education.fromResume"
	| "ai";

export type CoachQuestion = {
	code: "metric.entry" | "metric.about" | "who.about" | "outcome.entry";
	params: Record<string, string>;
};

export type CoachProposal = {
	id: string;
	section: LinkedInSection;
	entryId?: string;
	/** Where it lands, for people: "Experience, Data Analyst, Quillfield Labs". */
	label: string;
	before: string;
	after: string;
	why: ProposalWhy;
	/** The model's own one-line reason, when `why` is "ai". Shown as written, never trusted. */
	reasonText?: string;
	source: "resume" | "ai";
	/** What only the person can fill in: a figure, an outcome. Never answered for them. */
	questions: CoachQuestion[];
	/** What the new text says that nothing the person gave backs. Shown so they can check it before copying. */
	unsupported: UnsupportedClaim[];
};

const clamp = (value: string, max: number) => (value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`);

/** The claims in `text` that neither the resume nor the LinkedIn text it came from says. */
export function claimsToCheck(
	text: string,
	known: { source: string; resume: string; profile: string },
): UnsupportedClaim[] {
	return unverifiedClaims(text, { entry: known.source, document: `${known.resume}\n${known.profile}` });
}

function make(
	proposal: Omit<CoachProposal, "questions" | "unsupported" | "id"> & {
		questions?: CoachQuestion[];
		claims?: UnsupportedClaim[];
	},
	index: number,
): CoachProposal {
	const { questions = [], claims = [], ...rest } = proposal;
	return { ...rest, id: `${rest.section}-${rest.entryId ?? "all"}-${index}`, questions, unsupported: claims };
}

const skillNames = (data: ResumeData) =>
	data.sections.skills.items
		.filter((item) => !item.hidden)
		.map((item) => item.name.trim())
		.filter(Boolean);

/** Headline options the resume backs: position and top skills, or study and top skills, or the resume's own headline. */
export function headlineOptions(data: ResumeData, context: CoachContext): { text: string; why: ProposalWhy }[] {
	const skills = skillNames(data).slice(0, 3).join(" · ");
	const job = data.sections.experience.items.find((item) => !item.hidden && jobTitle(item));
	const school = data.sections.education.items.find((item) => !item.hidden && item.school.trim());
	const join = (parts: (string | undefined)[]) =>
		parts
			.map((part) => part?.trim())
			.filter(Boolean)
			.join(" | ");
	const options: { text: string; why: ProposalWhy }[] = [];
	if (data.basics.headline.trim()) options.push({ text: data.basics.headline.trim(), why: "headline.fromResume" });
	if (job) options.push({ text: join([jobTitle(job), skills]), why: "headline.fromResume" });
	if (school && (context.stage === "student" || context.stage === "early" || context.stage === "switcher")) {
		const study = [school.degree, school.area]
			.map((part) => part.trim())
			.filter(Boolean)
			.join(" ");
		const target = context.targetRoles[0];
		options.push({
			text: join([[study, school.school].filter(Boolean).join(", "), target ? `Seeking ${target}` : undefined, skills]),
			why: "headline.student",
		});
	}
	const seen = new Set<string>();
	return options
		.map((option) => ({ ...option, text: clamp(option.text, LINKEDIN_LIMITS.headline) }))
		.filter((option) => option.text && !seen.has(option.text.toLowerCase()) && seen.add(option.text.toLowerCase()));
}

/** Proposals from the person's own resume, with no model. Fewer proposals is the honest answer when there is little to build from. */
export function localProposals(profile: LinkedInProfile, resume: ResumeData, context: CoachContext): CoachProposal[] {
	const out: CoachProposal[] = [];
	const resumeText = resumeTextOf(resume);
	const known = (source: string) => ({ source, resume: resumeText, profile: profile.about });
	const add = (proposal: Parameters<typeof make>[0]) => out.push(make(proposal, out.length));

	for (const option of headlineOptions(resume, context).slice(0, 2)) {
		if (option.text.toLowerCase() === profile.headline.trim().toLowerCase()) continue;
		add({
			section: "headline",
			label: "Headline",
			before: profile.headline,
			after: option.text,
			why: option.why,
			source: "resume",
		});
	}

	const summary = lines(resume.summary.content);
	const jobs = resume.sections.experience.items.filter((item) => !item.hidden);
	const highlights = jobs
		.flatMap((job) => jobLines(job).map((line) => ({ line, company: job.company })))
		.sort((a, b) => Number(figuresIn(b.line).length > 0) - Number(figuresIn(a.line).length > 0))
		.slice(0, 3);
	const skills = skillNames(resume).slice(0, 12);
	const paragraphs = [
		summary.join(" "),
		highlights.map(({ line }) => `• ${line}`).join("\n"),
		skills.length > 0 ? skills.join(", ") : "",
	].filter(Boolean);
	const aboutAfter = clamp(paragraphs.join("\n\n"), LINKEDIN_LIMITS.about);
	if (aboutAfter && flatText(aboutAfter) !== flatText(profile.about)) {
		const questions: CoachQuestion[] = [];
		if (figuresIn(aboutAfter).length === 0) questions.push({ code: "metric.about", params: {} });
		if (summary.length === 0) questions.push({ code: "who.about", params: {} });
		add({
			section: "about",
			label: "About",
			before: profile.about,
			after: aboutAfter,
			why: "about.fromResume",
			source: "resume",
			questions,
			claims: claimsToCheck(aboutAfter, known(resumeText)),
		});
	}

	for (const entry of profile.experience) {
		const key = normalizeParty(entry.company);
		const job = key ? jobs.find((item) => normalizeParty(item.company) === key) : undefined;
		if (!job) continue;
		const resumeLines = jobLines(job);
		if (resumeLines.length === 0) continue;
		const after = resumeLines.map((line) => `• ${line.replace(/^[•\-*]\s*/, "")}`).join("\n");
		if (flatText(after) === flatText(entry.description)) continue;
		const thin =
			entry.description.trim().length < 80 ||
			(figuresIn(entry.description).length === 0 && figuresIn(after).length > 0);
		if (!thin) continue;
		add({
			section: "experience",
			entryId: entry.id,
			label: entryLabel(entry),
			before: entry.description,
			after: clamp(after, 2000),
			why: "experience.fromResume",
			source: "resume",
			questions: figuresIn(after).length === 0 ? [{ code: "metric.entry", params: { entry: entryLabel(entry) } }] : [],
			claims: claimsToCheck(after, known(resumeLines.join("\n"))),
		});
	}

	const have = new Set(profile.skills.map((skill) => normalizeParty(skill)));
	const missing = skills.filter((skill) => !have.has(normalizeParty(skill))).slice(0, 10);
	if (missing.length > 0) {
		const listed = new Set(context.keywords.map((term) => term.toLowerCase()));
		add({
			section: "skills",
			label: "Skills",
			before: profile.skills.join(", "),
			after: [...profile.skills, ...missing].slice(0, LINKEDIN_LIMITS.skills).join(", "),
			why: missing.some((skill) => listed.has(skill.toLowerCase())) ? "skills.listing" : "skills.fromResume",
			source: "resume",
		});
	}

	const schools = resume.sections.education.items.filter((item) => !item.hidden && item.school.trim());
	if (profile.education.filter((entry) => entry.school.trim()).length === 0 && schools.length > 0) {
		const after = schools
			.map((item) =>
				[
					item.school,
					[item.degree, item.area]
						.map((part) => part.trim())
						.filter(Boolean)
						.join(", "),
				]
					.filter(Boolean)
					.join(" · "),
			)
			.join("\n");
		add({ section: "education", label: "Education", before: "", after, why: "education.fromResume", source: "resume" });
	}
	return out;
}

const flatText = (text: string) =>
	text
		.toLowerCase()
		.replaceAll(/[^\p{L}\p{N}]+/gu, " ")
		.trim();

// ---------------------------------------------------------------------------------------------------------------------
// Consistency fixes, in either direction

export type ConsistencyFix = {
	id: string;
	findingId: string;
	/** Which side changes. The person decides which side is right; neither is changed for them. */
	direction: "linkedin" | "resume";
	action: "change" | "add" | "check";
	area: ConsistencyFinding["area"];
	subject: string;
	/** The text to put on that side, to copy. Null when the fix is to check or remove something. */
	copyText: string | null;
};

/** Fix options for every finding of a resume and LinkedIn comparison. Each is a proposal to accept, never applied. */
export function consistencyFixes(report: ConsistencyReport): ConsistencyFix[] {
	const fixes: ConsistencyFix[] = [];
	const add = (
		finding: ConsistencyFinding,
		direction: ConsistencyFix["direction"],
		action: ConsistencyFix["action"],
		copyText: string | null,
	) =>
		fixes.push({
			id: `${finding.id}-${direction}`,
			findingId: finding.id,
			direction,
			action,
			area: finding.area,
			subject: finding.subject,
			copyText,
		});
	for (const finding of report.findings) {
		if (finding.kind === "differs" || finding.kind === "note") {
			add(finding, "linkedin", "change", finding.resume);
			add(finding, "resume", "change", finding.profile);
		} else if (finding.kind === "only-on-resume") {
			add(finding, "linkedin", "add", finding.resume);
		} else {
			add(finding, "resume", "add", finding.profile);
			add(finding, "linkedin", "check", null);
		}
	}
	return fixes;
}

// ---------------------------------------------------------------------------------------------------------------------
// Templates: the facts to fill them with, and notes on the market

export type TemplateSlots = {
	position: string;
	company: string;
	school: string;
	study: string;
	skills: string[];
	targetRole: string;
};

/** The person's own facts for filling a template. An empty slot stays a visible `[placeholder]`, never a guess. */
export function templateSlots(resume: ResumeData | undefined, context: CoachContext): TemplateSlots {
	const job = resume?.sections.experience.items.find((item) => !item.hidden && (jobTitle(item) || item.company.trim()));
	const school = resume?.sections.education.items.find((item) => !item.hidden && item.school.trim());
	return {
		position: job ? jobTitle(job) : "",
		company: job?.company.trim() ?? "",
		school: school?.school.trim() ?? "",
		study: school
			? [school.degree, school.area]
					.map((part) => part.trim())
					.filter(Boolean)
					.join(" ")
			: "",
		skills: resume ? skillNames(resume).slice(0, 3) : [],
		targetRole: context.targetRoles[0] ?? "",
	};
}

export const hasOpenSlots = (text: string) => /\[[^\]\n]{1,60}\]/.test(text);

export const TEMPLATE_STAGES: readonly CareerStageHint[] = ["student", "early", "switcher"];

export type MarketNote = {
	code: "spelling" | "photo" | "personal" | "summary" | "authorization" | "term" | "linkedin";
	params: Record<string, string | number>;
};

/**
 * Tone notes for a target country, from the resume markets engine. They are conventions that recruiters and career
 * services describe, not rules and not promises, and the engine marks each country unreviewed until a local check.
 */
export function marketNotes(
	country: string | null | undefined,
): { notes: MarketNote[]; unreviewed: boolean } | undefined {
	const profile = marketResumeProfileFor(country);
	if (!profile) return undefined;
	const notes: MarketNote[] = [];
	if (profile.spelling !== "either") notes.push({ code: "spelling", params: { variant: profile.spelling } });
	notes.push({ code: "term", params: { english: profile.documentTerm.english, local: profile.documentTerm.local } });
	notes.push({ code: "photo", params: { level: profile.photo } });
	const discouraged = Object.entries(profile.personalDetails)
		.filter(([, level]) => level === "discouraged")
		.map(([key]) => key);
	if (discouraged.length > 0) notes.push({ code: "personal", params: { details: discouraged.join(", ") } });
	notes.push({ code: "summary", params: { words: profile.summary.maxWords } });
	notes.push({ code: "authorization", params: { level: profile.workAuthorization } });
	notes.push({ code: "linkedin", params: { level: profile.contact.linkedin } });
	return { notes, unreviewed: profile.review.status === "unreviewed" };
}

// ---------------------------------------------------------------------------------------------------------------------
// The weekly list

export type TodoCode =
	| "metric"
	| "headlineRole"
	| "aboutOpening"
	| "aboutFigure"
	| "skillsAdd"
	| "skillsKeyword"
	| "featured"
	| "photo"
	| "url"
	| "openToWork"
	| "location"
	| "jargon"
	| "recommendation"
	| "featuredRefresh"
	| "reread";

export type Todo = { id: string; code: TodoCode; section: LinkedInSection | null; params: Record<string, string> };

/** ISO week of a date, such as 2026-W49. The weekly list and what the person ticked off are keyed by it. */
export function isoWeekKey(date: Date): string {
	const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
	const weekday = day.getUTCDay() || 7;
	day.setUTCDate(day.getUTCDate() + 4 - weekday);
	const first = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
	const week = Math.ceil(((day.getTime() - first.getTime()) / 86_400_000 + 1) / 7);
	return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/**
 * A few small steps for one week, chosen from what the scores say is weakest and rotated by week so the same step does
 * not come back unchanged. The steps are for the person to do on LinkedIn themselves; lol posts and messages nothing.
 */
export function weeklyTodos(input: {
	scores: LinkedInScores;
	profile: LinkedInProfile;
	context: CoachContext;
	resume?: ResumeData;
	now: Date;
}): Todo[] {
	const { scores, profile, context, resume } = input;
	const week = isoWeekKey(input.now);
	const number = Number(week.slice(-2));
	const make = (code: TodoCode, section: LinkedInSection | null, params: Record<string, string> = {}): Todo => ({
		id: `${week}:${code}${params.entry ? `:${params.entry}` : ""}`,
		code,
		section,
		params,
	});
	const failed = (code: string) =>
		scores.sections.flatMap((section) => section.checks).some((item) => item.code === code && !item.ok);
	const candidates: Todo[] = [];

	const noFigures = scores.sections
		.find((section) => section.section === "experience")
		?.entries?.filter(
			(entry) => entry.checks.some((item) => item.code === "experience.figures" && !item.ok) || entry.score < 40,
		);
	if (noFigures && noFigures.length > 0) {
		const entry = noFigures[number % noFigures.length];
		if (entry) candidates.push(make("metric", "experience", { entry: entry.label }));
	}
	if (failed("headline.role") || failed("headline.present"))
		candidates.push(make("headlineRole", "headline", { role: context.targetRoles[0] ?? "" }));
	if (failed("about.present") || failed("about.opening")) candidates.push(make("aboutOpening", "about"));
	else if (failed("about.figures")) candidates.push(make("aboutFigure", "about"));
	if (failed("skills.count")) candidates.push(make("skillsAdd", "skills"));
	if (failed("skills.coverage") || failed("headline.keywords")) {
		const text = resume ? resumeTextOf(resume) : "";
		const trueOnes = context.keywords.filter(
			(term) => text && mentions(text, term) && !profile.skills.some((skill) => mentions(skill, term)),
		);
		if (trueOnes.length > 0)
			candidates.push(make("skillsKeyword", "skills", { term: trueOnes[number % trueOnes.length] ?? "" }));
	}
	if (failed("featured.some")) candidates.push(make("featured", "featured"));
	if (failed("photo.photo") || failed("photo.clear") || failed("photo.banner")) candidates.push(make("photo", "photo"));
	if (failed("url.present") || failed("url.custom")) candidates.push(make("url", "url"));
	if (failed("settings.openToWork")) candidates.push(make("openToWork", "settings"));
	if (failed("settings.location") || failed("settings.locationMatch")) candidates.push(make("location", "settings"));
	if (failed("headline.jargon") || failed("about.jargon")) candidates.push(make("jargon", null));

	// Rotate which of the weakest come first so a stuck step does not crowd out the rest week after week.
	const [first, ...rest] = candidates;
	const start = rest.length > 0 ? number % rest.length : 0;
	const chosen = [...(first ? [first] : []), ...[...rest.slice(start), ...rest.slice(0, start)].slice(0, 2)];
	chosen.push(number % 2 === 1 ? make("recommendation", null) : make("featuredRefresh", "featured"));
	if (chosen.length < 3) chosen.push(make("reread", null));
	return chosen;
}
