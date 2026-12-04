import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { stripHtml } from "@reactive-resume/utils/string";
import { mentions, roleWords } from "./linkedin-keywords";

/**
 * LinkedIn coach, scoring (D-078). The person gives us their profile (an export they downloaded or text they pasted)
 * and says a few things only they can see (photo, banner, Open to work). Nothing here reads LinkedIn, ranks anyone, or
 * says how many people will see a profile: a score is the weighted share of a plain checklist of clarity and
 * completeness checks the profile passes, each with its reason. A check that is not about the person (no target role
 * saved) is left out rather than failed. Profile text is untrusted data; it is only counted and quoted back.
 */
export const LINKEDIN_COACH_RUBRIC = { id: "lol-linkedin-coach", version: 1 } as const;

/** The limits LinkedIn publishes for these fields; it can change them. */
export const LINKEDIN_LIMITS = { headline: 220, about: 2600, skills: 50 } as const;

export type LinkedInSection =
	| "headline"
	| "about"
	| "experience"
	| "skills"
	| "education"
	| "featured"
	| "photo"
	| "url"
	| "settings";

export const LINKEDIN_SECTIONS: readonly LinkedInSection[] = [
	"headline",
	"about",
	"experience",
	"skills",
	"education",
	"featured",
	"photo",
	"url",
	"settings",
];

export type CareerStageHint = "student" | "early" | "switcher" | "experienced";

export type LinkedInExperience = { id: string; title: string; company: string; period: string; description: string };
export type LinkedInEducation = { id: string; school: string; degree: string; description: string };

/** What the person told us only they can see on their own profile. Unknown counts as not done. */
export type LinkedInSelfReport = {
	photo: boolean;
	photoClear: boolean;
	banner: boolean;
	/** How many items are in Featured. */
	featured: number;
	/** The person looked at the Open to work setting and it is how they want it. */
	openToWorkReviewed: boolean;
};

export type LinkedInProfile = {
	headline: string;
	about: string;
	experience: LinkedInExperience[];
	skills: string[];
	education: LinkedInEducation[];
	customUrl: string;
	location: string;
	self: LinkedInSelfReport;
};

export const emptyLinkedInProfile = (): LinkedInProfile => ({
	headline: "",
	about: "",
	experience: [],
	skills: [],
	education: [],
	customUrl: "",
	location: "",
	self: { photo: false, photoClear: false, banner: false, featured: 0, openToWorkReviewed: false },
});

/** What the coach knows about where the person is heading, all of it theirs: saved roles, places, saved postings. */
export type CoachContext = {
	targetRoles: string[];
	/** Cities or countries the person said they want to work in. */
	locations: string[];
	/** Terms from the person's own saved postings, most shared first. */
	keywords: string[];
	stage: CareerStageHint;
};

export type CheckCode =
	| "headline.present"
	| "headline.length"
	| "headline.role"
	| "headline.keywords"
	| "headline.jargon"
	| "headline.shouting"
	| "about.present"
	| "about.length"
	| "about.opening"
	| "about.voice"
	| "about.figures"
	| "about.keywords"
	| "about.jargon"
	| "about.repeats"
	| "about.paragraphs"
	| "experience.none"
	| "experience.described"
	| "experience.figures"
	| "experience.jargon"
	| "experience.repeats"
	| "experience.keywords"
	| "experience.sameText"
	| "skills.count"
	| "skills.coverage"
	| "skills.duplicates"
	| "skills.tooMany"
	| "education.present"
	| "education.complete"
	| "education.detail"
	| "featured.some"
	| "featured.several"
	| "photo.photo"
	| "photo.clear"
	| "photo.banner"
	| "url.present"
	| "url.custom"
	| "url.short"
	| "settings.location"
	| "settings.locationMatch"
	| "settings.openToWork";

export type Check = {
	code: CheckCode;
	ok: boolean;
	/** How much it counts toward the section score. */
	weight: number;
	/** Numbers and short words the reason quotes. */
	params: Record<string, string | number>;
};

export type EntryScore = { id: string; label: string; score: number; checks: Check[] };

export type SectionScore = {
	section: LinkedInSection;
	/** 0 to 100: the weighted share of this section's checks that pass. */
	score: number;
	checks: Check[];
	/** Experience only: one score per entry. */
	entries?: EntryScore[];
};

export type LinkedInScores = {
	rubric: typeof LINKEDIN_COACH_RUBRIC;
	sections: SectionScore[];
	/** The mean of the section scores. Not a ranking and not a prediction. */
	overall: number;
};

const share = (checks: readonly Check[]) => {
	const total = checks.reduce((sum, item) => sum + item.weight, 0);
	if (total === 0) return 0;
	return Math.round((100 * checks.reduce((sum, item) => sum + (item.ok ? item.weight : 0), 0)) / total);
};

const check = (code: CheckCode, ok: boolean, weight: number, params: Check["params"] = {}): Check => ({
	code,
	ok,
	weight,
	params,
});

/** Phrases that fill a line without telling a reader anything. Matched as whole words, any case. */
export const JARGON = [
	"results-driven",
	"result-driven",
	"detail-oriented",
	"team player",
	"self-starter",
	"go-getter",
	"hard-working",
	"hardworking",
	"passionate",
	"synergy",
	"synergies",
	"guru",
	"ninja",
	"rockstar",
	"rock star",
	"wizard",
	"thought leader",
	"visionary",
	"dynamic",
	"proven track record",
	"think outside the box",
	"out-of-the-box",
	"world-class",
	"best-in-class",
	"leverage",
	"leveraging",
	"seasoned",
	"motivated",
	"strategic thinker",
	"people person",
] as const;

export const jargonIn = (text: string): string[] => JARGON.filter((term) => mentions(text, term));

const FIRST_PERSON = /(?<![\p{L}\p{N}])(?:I|I'm|I’m|I've|I’ve|I'd|I’d|my|me)(?![\p{L}\p{N}])/u;
export const usesFirstPerson = (text: string) => FIRST_PERSON.test(text);

/** A figure: a number that is not just a year, such as 40%, 3 teams, $2M, 12k. */
export function figuresIn(text: string): string[] {
	return (text.match(/[$€£¥₹]?\d[\d.,]*\s?(?:%|[kKmMbB]\b|x\b|\+)?/g) ?? [])
		.map((match) => match.trim().replace(/[.,]+$/, ""))
		.filter((match) => !/^(?:19|20)\d{2}$/.test(match));
}

const words = (text: string) => text.split(/\s+/).filter(Boolean);
const flat = (text: string) =>
	text
		.toLowerCase()
		.replaceAll(/[^\p{L}\p{N} ]/gu, " ")
		.replaceAll(/\s+/g, " ")
		.trim();

const sentences = (text: string) =>
	text
		.split(/(?<=[.!?])\s+|\n+/)
		.map((sentence) => sentence.trim())
		.filter((sentence) => sentence.length > 0);

/** Sentences, or three-word runs, said more than once: the same thing twice reads as padding. */
export function repeatedPhrases(text: string): string[] {
	const seen = new Map<string, number>();
	for (const sentence of sentences(text)) {
		const key = flat(sentence);
		if (key.split(" ").length >= 4) seen.set(key, (seen.get(key) ?? 0) + 1);
	}
	const repeated = [...seen].filter(([, count]) => count > 1).map(([key]) => key);
	const tokens = flat(text).split(" ").filter(Boolean);
	const runs = new Map<string, number>();
	for (let index = 0; index + 3 <= tokens.length; index++) {
		const run = tokens.slice(index, index + 3).join(" ");
		runs.set(run, (runs.get(run) ?? 0) + 1);
	}
	for (const [run, count] of runs)
		if (count >= 3 && !repeated.some((key) => key.includes(run)) && !/^(?:and|the|of|to|in|for|with|a) /.test(run))
			repeated.push(run);
	return repeated;
}

/** Whether a text names one of the person's target roles: the whole title, or its one distinctive word. */
export function mentionsRole(text: string, roles: readonly string[]): boolean {
	return roles.some((role) => {
		if (mentions(text, role)) return true;
		const own = roleWords(role);
		const hits = own.filter((word) => mentions(text, word)).length;
		return own.length === 1 ? hits === 1 : hits >= 2;
	});
}

const keywordHits = (text: string, keywords: readonly string[]) => keywords.filter((term) => mentions(text, term));
const topKeywords = (keywords: readonly string[]) => keywords.slice(0, 12);

function headlineChecks(profile: LinkedInProfile, context: CoachContext): Check[] {
	const text = profile.headline.trim();
	const checks = [check("headline.present", text.length > 0, 3)];
	if (text.length === 0) return checks;
	checks.push(
		check("headline.length", text.length >= 30 && text.length <= LINKEDIN_LIMITS.headline, 2, {
			length: text.length,
			max: LINKEDIN_LIMITS.headline,
		}),
	);
	if (context.targetRoles.length > 0)
		checks.push(
			check("headline.role", mentionsRole(text, context.targetRoles), 3, { role: context.targetRoles[0] ?? "" }),
		);
	const keywords = topKeywords(context.keywords);
	if (keywords.length > 0)
		checks.push(
			check("headline.keywords", keywordHits(text, keywords).length >= 2, 2, {
				found: keywordHits(text, keywords).length,
			}),
		);
	const jargon = jargonIn(text);
	checks.push(check("headline.jargon", jargon.length === 0, 1, { terms: jargon.join(", ") }));
	const letters = text.replaceAll(/[^\p{L}]/gu, "");
	const upper = letters.replaceAll(/[^\p{Lu}]/gu, "");
	checks.push(check("headline.shouting", letters.length < 12 || upper.length / letters.length < 0.6, 1));
	return checks;
}

function aboutChecks(profile: LinkedInProfile, context: CoachContext): Check[] {
	const text = profile.about.trim();
	const checks = [check("about.present", text.length > 0, 3)];
	if (text.length === 0) return checks;
	checks.push(
		check("about.length", words(text).length >= 60 && text.length <= LINKEDIN_LIMITS.about, 2, {
			words: words(text).length,
			length: text.length,
			max: LINKEDIN_LIMITS.about,
		}),
	);
	// Only the first lines show before "see more", so they should say who this is.
	const opening = text.slice(0, 220);
	const clear = context.targetRoles.length > 0 ? mentionsRole(opening, context.targetRoles) : opening.length >= 60;
	checks.push(check("about.opening", clear && !/^i am a passionate/i.test(opening), 2));
	checks.push(check("about.voice", usesFirstPerson(text), 1));
	const figures = figuresIn(text);
	checks.push(check("about.figures", figures.length > 0, 2, { found: figures.length }));
	const keywords = topKeywords(context.keywords);
	if (keywords.length > 0)
		checks.push(
			check("about.keywords", keywordHits(text, keywords).length >= 3, 2, {
				found: keywordHits(text, keywords).length,
			}),
		);
	const jargon = jargonIn(text);
	checks.push(check("about.jargon", jargon.length === 0, 1, { terms: jargon.join(", ") }));
	const repeats = repeatedPhrases(text);
	checks.push(check("about.repeats", repeats.length === 0, 1, { phrase: repeats[0] ?? "" }));
	checks.push(check("about.paragraphs", text.length < 600 || /\n\s*\n/.test(text), 1));
	return checks;
}

export const entryLabel = (entry: { title: string; company: string }) =>
	[entry.title.trim(), entry.company.trim()].filter(Boolean).join(", ") || "Untitled";

function entryChecks(entry: LinkedInExperience, context: CoachContext): Check[] {
	const text = entry.description.trim();
	const checks = [check("experience.described", text.length >= 80, 3, { length: text.length })];
	if (text.length === 0) return checks;
	checks.push(check("experience.figures", figuresIn(text).length > 0, 3, { found: figuresIn(text).length }));
	const jargon = jargonIn(text);
	checks.push(check("experience.jargon", jargon.length === 0, 1, { terms: jargon.join(", ") }));
	checks.push(check("experience.repeats", repeatedPhrases(text).length === 0, 1));
	const keywords = topKeywords(context.keywords);
	if (keywords.length > 0) checks.push(check("experience.keywords", keywordHits(text, keywords).length >= 1, 1));
	return checks;
}

/** The same long sentence under more than one job reads as copy and paste. */
function sharedSentences(entries: readonly LinkedInExperience[]): string[] {
	const owners = new Map<string, Set<string>>();
	for (const entry of entries)
		for (const sentence of sentences(entry.description)) {
			const key = flat(sentence);
			if (key.split(" ").length < 5) continue;
			owners.set(key, (owners.get(key) ?? new Set<string>()).add(entry.id));
		}
	return [...owners].filter(([, ids]) => ids.size > 1).map(([key]) => key);
}

function experienceSection(profile: LinkedInProfile, context: CoachContext): SectionScore {
	if (profile.experience.length === 0)
		return { section: "experience", score: 0, checks: [check("experience.none", false, 1)], entries: [] };
	const entries = profile.experience.map((entry) => {
		const checks = entryChecks(entry, context);
		return { id: entry.id, label: entryLabel(entry), score: share(checks), checks };
	});
	const shared = sharedSentences(profile.experience);
	const checks = profile.experience.length > 1 ? [check("experience.sameText", shared.length === 0, 1)] : [];
	const mean = entries.reduce((sum, entry) => sum + entry.score, 0) / entries.length;
	return {
		section: "experience",
		score: Math.round(shared.length > 0 ? Math.max(mean - 10, 0) : mean),
		checks,
		entries,
	};
}

function skillsChecks(profile: LinkedInProfile, context: CoachContext): Check[] {
	const skills = profile.skills.map((skill) => skill.trim()).filter(Boolean);
	const checks = [check("skills.count", skills.length >= 5, 3, { count: skills.length })];
	const keywords = topKeywords(context.keywords);
	if (keywords.length > 0) {
		const found = keywordHits(skills.join("\n"), keywords).length;
		checks.push(check("skills.coverage", found >= Math.min(3, keywords.length), 3, { found }));
	}
	const lower = skills.map((skill) => skill.toLowerCase());
	checks.push(check("skills.duplicates", new Set(lower).size === lower.length, 1));
	checks.push(check("skills.tooMany", skills.length <= LINKEDIN_LIMITS.skills, 1, { max: LINKEDIN_LIMITS.skills }));
	return checks;
}

function educationChecks(profile: LinkedInProfile, context: CoachContext): Check[] {
	const entries = profile.education.filter((entry) => entry.school.trim());
	const needed = context.stage === "student" || context.stage === "early";
	const checks = [check("education.present", entries.length > 0, needed ? 3 : 2)];
	if (entries.length === 0) return checks;
	checks.push(
		check(
			"education.complete",
			entries.every((entry) => entry.degree.trim() !== ""),
			2,
		),
	);
	if (needed)
		checks.push(
			check(
				"education.detail",
				entries.some((entry) => entry.description.trim().length >= 40),
				1,
			),
		);
	return checks;
}

const featuredChecks = (profile: LinkedInProfile): Check[] => [
	check("featured.some", profile.self.featured >= 1, 4, { count: profile.self.featured }),
	check("featured.several", profile.self.featured >= 3, 2, { count: profile.self.featured }),
];

const photoChecks = (profile: LinkedInProfile): Check[] => [
	check("photo.photo", profile.self.photo, 3),
	check("photo.clear", profile.self.photoClear, 2),
	check("photo.banner", profile.self.banner, 1),
];

/** The part after /in/ of a profile address, or null when the text is not one. */
export function linkedInHandle(value: string): string | null {
	const match = /(?:^|\/\/)(?:[\w-]+\.)?linkedin\.com\/in\/([^/?#\s]{3,100})/i.exec(value.trim());
	if (!match?.[1]) return null;
	try {
		return decodeURIComponent(match[1]);
	} catch {
		return match[1];
	}
}

/** An address LinkedIn made for you ends in a run of letters and digits; a chosen one reads as a name. */
const generatedLooking = (handle: string) => /-[a-z0-9]{6,}$/i.test(handle) && /\d/.test(handle.split("-").pop() ?? "");

function urlChecks(profile: LinkedInProfile): Check[] {
	const handle = linkedInHandle(profile.customUrl);
	const checks = [check("url.present", handle !== null, 3)];
	if (!handle) return checks;
	checks.push(check("url.custom", !generatedLooking(handle), 3, { handle }));
	checks.push(check("url.short", handle.length <= 30, 1, { length: handle.length }));
	return checks;
}

function settingsChecks(profile: LinkedInProfile, context: CoachContext): Check[] {
	const place = flat(profile.location);
	const checks = [check("settings.location", place !== "", 3)];
	if (place && context.locations.length > 0) {
		const here = flat(profile.location.split(",")[0] ?? "");
		const matches = context.locations.some((wanted) => {
			const target = flat(wanted.split(",")[0] ?? "");
			return target !== "" && (place.includes(target) || (here !== "" && target.includes(here)));
		});
		checks.push(check("settings.locationMatch", matches, 1, { wanted: context.locations[0] ?? "" }));
	}
	checks.push(check("settings.openToWork", profile.self.openToWorkReviewed, 2));
	return checks;
}

/** Scores every section. Pure: the same profile and context always give the same scores. */
export function scoreLinkedInProfile(profile: LinkedInProfile, context: CoachContext): LinkedInScores {
	const make = (section: LinkedInSection, checks: Check[]): SectionScore => ({ section, score: share(checks), checks });
	const sections: SectionScore[] = [
		make("headline", headlineChecks(profile, context)),
		make("about", aboutChecks(profile, context)),
		experienceSection(profile, context),
		make("skills", skillsChecks(profile, context)),
		make("education", educationChecks(profile, context)),
		make("featured", featuredChecks(profile)),
		make("photo", photoChecks(profile)),
		make("url", urlChecks(profile)),
		make("settings", settingsChecks(profile, context)),
	];
	return {
		rubric: LINKEDIN_COACH_RUBRIC,
		sections,
		overall: Math.round(sections.reduce((sum, section) => sum + section.score, 0) / sections.length),
	};
}

const decode = (text: string) =>
	text
		.replaceAll("&amp;", "&")
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&quot;", '"')
		.replaceAll("&#39;", "'");

/** The lines of a rich-text field: each paragraph and list item on its own line, tags and entities gone. */
export const htmlLines = (html: string): string[] =>
	decode(stripHtml(html.replaceAll(/<\/(?:p|li|div|h\d)>|<br\s*\/?>/gi, "\n")))
		.split(/\n+/)
		.map((line) => line.replaceAll(/\s+/g, " ").trim())
		.filter(Boolean);

/** Every visible word of a resume as one text, for checking whether it already says something. */
export function resumeTextOf(data: ResumeData): string {
	const parts: string[] = [data.basics.headline, ...htmlLines(data.summary.content)];
	const sections = data.sections as unknown as Record<string, { hidden?: boolean; items?: Record<string, unknown>[] }>;
	for (const section of Object.values(sections))
		for (const item of section.items ?? []) {
			if (item.hidden === true) continue;
			for (const value of Object.values(item)) {
				if (typeof value === "string") parts.push(...htmlLines(value));
				else if (Array.isArray(value)) parts.push(...value.map((entry) => (typeof entry === "string" ? entry : "")));
			}
		}
	return parts.filter(Boolean).join("\n");
}

/** Which of the keywords the profile already uses and where; the rest are worth adding only if they are true. */
export function keywordCoverage(profile: LinkedInProfile, keywords: readonly string[], resume?: ResumeData) {
	const resumeText = resume ? resumeTextOf(resume) : "";
	return keywords.map((term) => {
		const on: LinkedInSection[] = [];
		if (mentions(profile.headline, term)) on.push("headline");
		if (mentions(profile.about, term)) on.push("about");
		if (profile.experience.some((entry) => mentions(`${entry.title} ${entry.description}`, term)))
			on.push("experience");
		if (profile.skills.some((skill) => mentions(skill, term))) on.push("skills");
		return { term, on, onResume: resumeText !== "" && mentions(resumeText, term) };
	});
}
