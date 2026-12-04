import type { MarketProposal } from "./market-proposal";
import type { Proposal } from "./proposals";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type {
	CareerStage,
	ConventionLevel,
	MarketResumeProfile,
	MarketSectionKey,
	PersonalDetailKey,
} from "@reactive-resume/schema/resume/market-profile";
import { marketResumeProfileFor } from "@reactive-resume/schema/resume/market-profile";
import { fnv1a, generateId } from "@reactive-resume/utils/string";
import { createEntry } from "./entries";
import { marketProposalId, replaceOperations } from "./market-proposal";
import { findSpelling, respell } from "./market-spelling";
import {
	desiredOrder,
	effectiveTitle,
	hidePhotoProposal,
	inferCareerStage,
	isEnglish,
	isKnownEnglishTitle,
	normalizeTargets,
	placeName,
	placeNames,
	removeCustomFieldProposal,
	reorderSectionsProposal,
	resumeWordCount,
	setDateFormatProposal,
	setPageFormatProposal,
	setSectionHiddenProposal,
	setSectionTitleProposal,
	summaryWordCount,
	textProposal,
	titleAccepted,
	visibleItems,
} from "./market-utils";
import { blockText, collectPassages } from "./proposals";

/**
 * How serious a finding is. "fix": the market's convention is clear and the resume goes against it; "consider": worth a
 * look, depends on the person's situation; "info": good to know, nothing to change.
 */
export type MarketFindingSeverity = "fix" | "consider" | "info";

export type MarketFindingCode =
	| "photo-shown"
	| "personal-detail"
	| "national-id"
	| "too-many-pages"
	| "over-word-budget"
	| "page-format"
	| "date-format"
	| "date-format-mixed"
	| "spelling-variant"
	| "spelling-mixed"
	| "section-missing"
	| "section-hidden"
	| "section-title"
	| "section-order"
	| "summary-long"
	| "contact-phone"
	| "contact-city"
	| "contact-address"
	| "references-listed"
	| "references-expected"
	| "scope-note"
	| "no-profile"
	| "conflict";

export type MarketFinding = {
	/** Stable for the same problem and proposal: safe as a React key and for remembering a dismissal. */
	id: string;
	code: MarketFindingCode;
	severity: MarketFindingSeverity;
	/** Where it is, as a JSON-pointer-like path into the resume (`/picture`, `/metadata/page/format`...). */
	path: string;
	/** The resume section it concerns, when it concerns one. */
	section?: MarketSectionKey | "basics";
	/** Plain, kind, specific: what to change and why. Never a rule of law, never a promise of results. */
	message: string;
	/** For missing items: a question for the person to answer in their own words. Never answered for them. */
	question?: string;
	/** The target countries whose conventions this comes from, in the order the person listed them. */
	markets: string[];
	/** A change the person can accept or reject on its own. Absent when only they can do it. */
	proposal?: MarketProposal;
	/** Other findings (usually from another target country) whose proposals contradict this one. */
	conflictsWith?: string[];
};

export type MarketCheckOptions = {
	/** The person's own choice of stage. Otherwise inferred, cautiously, from the resume. */
	careerStage?: CareerStage;
	/** For stage inference; defaults to now. Pass it for reproducible results. */
	now?: Date;
	/** Pages the preview actually renders, when known; otherwise the authored page count is used. */
	renderedPageCount?: number;
	/** The heading the editor prints for a section with no title of its own (the translated default). */
	defaultSectionTitle?: (key: MarketSectionKey) => string | undefined;
	/** IDs for entries a proposal adds; defaults to random IDs. */
	newId?: () => string;
	/** Leave out "info" findings. */
	includeInfo?: boolean;
};

type Draft = {
	key: string;
	group?: string;
	code: MarketFindingCode;
	severity: MarketFindingSeverity;
	topic: string;
	path: string;
	section?: MarketFinding["section"];
	market: string;
	message: (names: string) => string;
	question?: string;
	proposal?: MarketProposal;
};

const SEVERITY_RANK: Record<MarketFindingSeverity, number> = { fix: 0, consider: 1, info: 2 };
const TOPICS = [
	"personal-details",
	"photo",
	"page-length",
	"page-format",
	"date-format",
	"spelling",
	"sections",
	"contact",
	"summary",
	"references",
	"scope",
	"conflict",
	"no-profile",
];

// --- personal details found in the contact line ------------------------------------------------------------------

const DETAIL_PATTERNS: Record<PersonalDetailKey, RegExp> = {
	dateOfBirth:
		/\b(date of birth|d\.?o\.?b\b|birth ?date|birthday|born on|geburtsdatum|geboren am|date de naissance|n[ée]e? le|fecha de nacimiento|data di nascita|f[öo]delsedatum)\b|生年月日/iu,
	maritalStatus:
		/\b(marital status|civil status|family status|familienstand|[ée]tat civil|situation familiale|estado civil|stato civile|civilst[åa]nd)\b|\b(married|unmarried)\b/iu,
	nationality: /\b(nationality|staatsangeh[öo]rigkeit|nationalit[ée]|nacionalidad|nazionalit[àa]|medborgarskap)\b/iu,
	gender: /\b(gender|sex)\s*[:\-–]|\b(geschlecht|sexe|sexo|sesso)\b|^\s*(male|female)\s*$/iu,
	nationalId:
		/\b(passport( ?(no|number|#))?|aadhaar|aadhar|ssn|social security|national (id|identity)|nric|steuer-?id|tax id)\b|\bpan\s*[:#]/iu,
};

const DETAIL_NAME: Record<PersonalDetailKey, string> = {
	dateOfBirth: "date of birth",
	maritalStatus: "marital status",
	nationality: "nationality",
	gender: "gender",
	nationalId: "an identity or tax number",
};

type DetailHit = { detail: PersonalDetailKey; path: string; where: string; fieldId?: string };

/** Personal details written in the contact line, headline, location or summary. Order is the page's. */
export function findPersonalDetails(resume: ResumeData): DetailHit[] {
	const hits: DetailHit[] = [];
	const scan = (text: string, path: string, where: string, fieldId?: string) => {
		for (const detail of Object.keys(DETAIL_PATTERNS) as PersonalDetailKey[])
			if (DETAIL_PATTERNS[detail].test(text)) hits.push({ detail, path, where, ...(fieldId ? { fieldId } : {}) });
	};
	scan(resume.basics.headline, "/basics/headline", "your headline");
	scan(resume.basics.location, "/basics/location", "your location line");
	for (const [index, field] of resume.basics.customFields.entries())
		scan(
			field.text,
			`/basics/customFields/${index}`,
			`"${field.text.trim().slice(0, 40)}" in your contact line`,
			field.id,
		);
	if (!resume.summary.hidden) scan(blockText(resume.summary.content), "/summary/content", "your summary");
	return hits;
}

const ADDRESS =
	/\b\d{1,5}[a-z]?\s+[\p{L}.' -]{2,30}\b(street|st\.|road|rd\.|avenue|ave\.?|lane|drive|boulevard|blvd)\b|(stra(ß|ss)e|str\.|\brue\b|\bcalle\b|\bvia\b)\s*\d*/iu;

// --- helpers ----------------------------------------------------------------------------------------------------

function addDraftEntryProposal(
	resume: ResumeData,
	key: Exclude<MarketSectionKey, "summary">,
	markets: readonly string[],
	why: string,
	newId: () => string,
): MarketProposal {
	const type = key as Parameters<typeof createEntry>[0];
	const entry = { ...createEntry(type), id: newId() };
	const section = resume.sections[key as keyof ResumeData["sections"]];
	const index = section.items.length;
	const operations = [
		{ op: "test" as const, path: `/sections/${key}/items`, value: section.items },
		{ op: "add" as const, path: `/sections/${key}/items/-`, value: entry },
	];
	const inverse = [
		{ op: "test" as const, path: `/sections/${key}/items/${index}/id`, value: entry.id },
		{ op: "remove" as const, path: `/sections/${key}/items/${index}` },
	];
	const pages = resume.metadata.layout.pages;
	if (!pages.some((page) => [...page.main, ...page.sidebar].includes(key))) {
		const next = structuredClone(pages);
		if (!next[0]) next.push({ fullWidth: false, main: [], sidebar: [] });
		next[0]?.main.push(key);
		const layout = replaceOperations("/metadata/layout/pages", pages, next);
		operations.push(...(layout.operations as typeof operations));
		inverse.unshift(...(layout.inverse as typeof inverse));
	}
	return {
		kind: "patch",
		// The new entry gets a fresh id on every check, so it stays out of the hash: skipping the suggestion holds.
		id: marketProposalId(["draft-entry", key, index]),
		label: "Add an empty entry to fill in",
		why,
		markets: [...markets],
		operations,
		inverse,
		removesContent: false,
	};
}

const rank = (level: ConventionLevel) => ["discouraged", "optional", "common", "expected"].indexOf(level);

// --- the check ---------------------------------------------------------------------------------------------------

/**
 * Compares a resume with the conventions of up to three target countries and lists what to change, kindly and
 * specifically. Pure: the resume is never changed, nothing is generated (a missing item is a question for the person),
 * and every automated change is a proposal that is accepted or rejected on its own. The same output for the same input.
 */
export function marketResumeCheck(
	resume: ResumeData,
	targetCountries: readonly string[],
	options: MarketCheckOptions = {},
): MarketFinding[] {
	const countries = normalizeTargets(targetCountries);
	const stage = options.careerStage ?? inferCareerStage(resume, options.now);
	const newId = options.newId ?? generateId;
	const drafts: Draft[] = [];
	const english = isEnglish(resume);

	for (const country of countries) {
		const profile = marketResumeProfileFor(country);
		if (!profile) {
			drafts.push({
				key: `no-profile|${country}`,
				code: "no-profile",
				severity: "info",
				topic: "no-profile",
				path: "/",
				market: country,
				message: (names) =>
					`We don't have resume conventions for ${names} yet, so nothing was checked for it. Your resume still works there.`,
			});
			continue;
		}
		checkMarket(resume, profile, stage, english, options, newId, drafts);
	}

	return finish(drafts, countries, options.includeInfo !== false);
}

function checkMarket(
	resume: ResumeData,
	profile: MarketResumeProfile,
	stage: CareerStage,
	english: boolean,
	options: MarketCheckOptions,
	newId: () => string,
	drafts: Draft[],
) {
	const market = profile.country;
	const add = (draft: Omit<Draft, "market" | "key"> & { key?: string }) =>
		drafts.push({
			...draft,
			market,
			key: draft.key ?? `${draft.code}|${draft.path}|${draft.proposal?.id ?? ""}`,
		});
	const term = profile.documentTerm.english;

	// Photo.
	const photoShown = !resume.picture.hidden && resume.picture.url.trim() !== "";
	if (photoShown && profile.photo === "discouraged")
		add({
			code: "photo-shown",
			severity: "fix",
			topic: "photo",
			path: "/picture",
			section: "basics",
			message: (names) =>
				`In ${names}, a photo is usually left off a ${term}. Hiding it keeps the picture saved, so you can show it again any time.`,
			proposal: hidePhotoProposal(resume, [market], `A photo is not the convention in ${placeName(market)}.`),
		});
	else if (!photoShown && profile.photo === "common")
		add({
			code: "photo-shown",
			severity: "info",
			topic: "photo",
			path: "/picture",
			section: "basics",
			message: (names) =>
				`A photo is common in ${names}, though always optional. Add one only if you want to; nothing is wrong without it.`,
		});

	// Personal details written into the contact line, headline, location or summary.
	for (const hit of findPersonalDetails(resume)) {
		const level = profile.personalDetails[hit.detail];
		if (level !== "discouraged") continue;
		const proposal = hit.fieldId
			? removeCustomFieldProposal(
					resume,
					hit.fieldId,
					[market],
					hit.detail === "nationalId"
						? "Identity and tax numbers aren't needed to apply and can be misused."
						: `${placeName(market)} resumes usually leave ${DETAIL_NAME[hit.detail]} off.`,
				)
			: undefined;
		const nationalId = hit.detail === "nationalId";
		add({
			code: nationalId ? "national-id" : "personal-detail",
			severity: "fix",
			topic: "personal-details",
			path: hit.path,
			section: "basics",
			key: `${nationalId ? "national-id" : "personal-detail"}|${hit.path}|${hit.detail}|${proposal?.id ?? ""}`,
			message: (names) =>
				nationalId
					? `${hit.where} looks like ${DETAIL_NAME[hit.detail]}. Employers don't need it to read an application, and it's a privacy risk, so it's usual to leave it off.`
					: `In ${names}, ${DETAIL_NAME[hit.detail]} is usually left off. ${hit.where} mentions it. ${proposal ? "You can take it off (it can be put back)." : "You can edit it in Write."}`,
			...(proposal ? { proposal } : {}),
		});
	}

	// Page length and budget.
	const pages = options.renderedPageCount ?? resume.metadata.layout.pages.length;
	const maxPages = profile.length[stage];
	const words = resumeWordCount(resume);
	const budget = maxPages * profile.length.wordsPerPage;
	const stageName = { student: "a student", early: "early in your career", experienced: "experienced" }[stage];
	if (pages > maxPages)
		add({
			code: "too-many-pages",
			severity: "fix",
			topic: "page-length",
			path: "/metadata/layout/pages",
			message: (names) =>
				`In ${names}, ${stageName === "a student" ? "students" : "people " + stageName} usually keep a ${term} to ${maxPages} page${maxPages === 1 ? "" : "s"}; yours runs to ${pages}. Tightening older or less relevant entries usually does it. The suggestions are yours to accept or skip.`,
			key: `too-many-pages|${maxPages}|${pages}`,
		});
	else if (words > budget * 1.15)
		add({
			code: "over-word-budget",
			severity: "consider",
			topic: "page-length",
			path: "/metadata/layout/pages",
			message: (names) =>
				`There are about ${words} words, and a ${maxPages}-page ${term} in ${names} usually holds around ${budget}. If the preview spills onto another page, trimming the oldest or weakest bullets will help. This is a rough estimate, not a measurement.`,
			key: `over-word-budget|${maxPages}`,
		});

	// Paper size.
	const paper = profile.paper;
	if (resume.metadata.page.format !== paper && resume.metadata.page.format !== "free-form")
		add({
			code: "page-format",
			severity: "consider",
			topic: "page-format",
			path: "/metadata/page/format",
			group: "page-format",
			message: (names) =>
				`In ${names}, ${paper === "letter" ? "US Letter" : "A4"} is the usual paper size; this resume is set to ${resume.metadata.page.format === "letter" ? "US Letter" : "A4"}. Print and PDF layouts shift slightly between them.`,
			proposal: setPageFormatProposal(
				resume,
				paper,
				[market],
				`${paper === "letter" ? "US Letter" : "A4"} is the paper size in ${placeName(market)}.`,
			),
		});

	// Date format: one setting prints every date.
	const dateFormat = resume.metadata.page.dateFormat;
	if (dateFormat && !profile.dateFormats.includes(dateFormat) && hasDates(resume)) {
		const preferred = profile.dateFormats[0] ?? "short";
		add({
			code: "date-format",
			severity: "consider",
			topic: "date-format",
			path: "/metadata/page/dateFormat",
			group: "date-format",
			message: (names) =>
				`Dates in ${names} are usually written like ${EXAMPLE[preferred]}; yours print like ${EXAMPLE[dateFormat]}. Either is readable, but matching the local habit looks more at home.`,
			proposal: setDateFormatProposal(
				resume,
				preferred,
				[market],
				`${EXAMPLE[preferred]} is the usual style in ${placeName(market)}.`,
			),
		});
	}

	// Spelling (English documents only).
	if (english) spellingDrafts(resume, profile, add);

	// Sections: missing, hidden, titles, order.
	sectionDrafts(resume, profile, stage, english, options, newId, add);

	// Contact line.
	contactDrafts(resume, profile, add);

	// Summary length.
	const summaryWords = summaryWordCount(resume);
	if (summaryWords > profile.summary.maxWords)
		add({
			code: "summary-long",
			severity: "consider",
			topic: "summary",
			path: "/summary/content",
			section: "summary",
			key: `summary-long|${profile.summary.maxWords}`,
			message: (names) =>
				`Your summary is ${summaryWords} words. In ${names}, about ${profile.summary.maxWords} or fewer reads best (three or four lines). Keep the strongest sentences in your own words; the assistant can suggest cuts you accept one by one.`,
		});

	// References.
	const referenceItems = visibleItems(resume, "references");
	if (profile.references === "omit" && referenceItems.length > 0) {
		const proposal = setSectionHiddenProposal(
			resume,
			"references",
			true,
			[market],
			`Listing references is not the convention in ${placeName(market)}.`,
		);
		add({
			code: "references-listed",
			severity: "consider",
			topic: "references",
			path: "/sections/references/hidden",
			section: "references",
			message: (names) =>
				`In ${names}, references are given when an employer asks, not listed on the ${term}. Hiding the section keeps what you wrote for when you're asked.`,
			proposal,
		});
	} else if (profile.references === "list" && referenceItems.length === 0)
		add({
			code: "references-expected",
			severity: "info",
			topic: "references",
			path: "/sections/references",
			section: "references",
			message: (names) =>
				`In ${names}, naming two referees is common once a process is under way. Ask people first and add them only when they agree.`,
			question: "Who has agreed to act as a referee for you?",
		});

	// Scope notes (for example the Japanese rirekisho).
	for (const note of profile.scopeNotes)
		add({
			code: "scope-note",
			severity: "info",
			topic: "scope",
			path: "/",
			key: `scope-note|${market}|${note}`,
			message: () => note,
		});
}

const EXAMPLE = { short: "Mar 2022", long: "March 2022", numeric: "03/2022", iso: "2022-03" } as const;

function hasDates(resume: ResumeData): boolean {
	const sections = [...Object.values(resume.sections), ...resume.customSections];
	return sections.some((section) =>
		(section.items as unknown as { hidden?: boolean; dates?: { start?: string | null; raw?: string } }[]).some(
			(item) => !item.hidden && (item.dates?.start || item.dates?.raw),
		),
	);
}

type Add = (draft: Omit<Draft, "market" | "key"> & { key?: string }) => void;

// --- spelling ----------------------------------------------------------------------------------------------------

function spellingDrafts(resume: ResumeData, profile: MarketResumeProfile, add: Add) {
	const labels = {
		summary: "Summary",
		sectionTitle: (id: string) => id,
		entryTitle: (_type: string, entry: Record<string, unknown>) =>
			String(entry.company ?? entry.school ?? entry.name ?? entry.title ?? entry.organization ?? ""),
		bullet: (n: number) => `bullet ${n}`,
		paragraph: (n: number) => `paragraph ${n}`,
	};
	const passages = collectPassages(resume, labels);
	const ukCount = passages.reduce((sum, passage) => sum + findSpelling(passage.html, "uk").length, 0);
	const usCount = passages.reduce((sum, passage) => sum + findSpelling(passage.html, "us").length, 0);
	let wrong: "uk" | "us" | undefined;
	let code: MarketFindingCode = "spelling-variant";
	let toward: "us" | "uk";
	if (profile.spelling === "us") [wrong, toward] = ["uk", "us"];
	else if (profile.spelling === "uk") [wrong, toward] = ["us", "uk"];
	else if (ukCount > 0 && usCount > 0) {
		code = "spelling-mixed";
		const tieUs = /^en-(US|CA)$/.test(resume.metadata.page.locale);
		const minority = ukCount < usCount || (ukCount === usCount && tieUs) ? "uk" : "us";
		[wrong, toward] = [minority, minority === "uk" ? "us" : "uk"];
	} else return;
	const towardName = toward === "us" ? "American" : "British";
	for (const passage of passages) {
		const hits = findSpelling(passage.html, wrong);
		if (hits.length === 0) continue;
		const after = respell(passage.html, wrong);
		if (after === passage.html) continue;
		const proposal: Proposal = {
			id: `spell_${passage.id}_${toward}`,
			target: passage.target,
			location: passage.location,
			before: passage.html,
			after,
			why: `${towardName} spelling is the habit here: ${hits.map((hit) => `${hit.from} → ${hit.to}`).join(", ")}.`,
			status: "pending",
			source: "check",
		};
		const path = pathFor(passage.target);
		const words = hits.map((hit) => `"${hit.from}"`).join(", ");
		add({
			code,
			severity: "consider",
			topic: "spelling",
			path,
			group: "spelling",
			key: `${code}|${path}|${passage.id}|${toward}`,
			message: (names) =>
				code === "spelling-mixed"
					? `This ${passage.location.toLowerCase()} mixes spelling styles (${words}). Matching the rest of the document, ${towardName} spelling, reads as more careful. Names are never changed.`
					: `${names === "" ? "" : `In ${names}, `}${towardName} spelling is the usual style, and ${passage.location.toLowerCase()} uses ${words}. Names are never changed.`,
			proposal: textProposal(proposal, [profile.country], `Use ${towardName} spelling here`),
		});
	}
}

const pathFor = (target: {
	sectionId: string;
	itemId?: string | undefined;
	roleId?: string | undefined;
	field: string;
}) =>
	target.sectionId === "summary"
		? "/summary/content"
		: `/sections/${target.sectionId}/items/${target.itemId ?? ""}${target.roleId ? `/roles/${target.roleId}` : ""}/${target.field}`;

// --- sections ----------------------------------------------------------------------------------------------------

function sectionDrafts(
	resume: ResumeData,
	profile: MarketResumeProfile,
	stage: CareerStage,
	english: boolean,
	options: MarketCheckOptions,
	newId: () => string,
	add: Add,
) {
	const market = profile.country;
	const term = profile.documentTerm.english;

	for (const key of profile.sections.expected[stage]) {
		if (key === "summary" || visibleItems(resume, key).length > 0) continue;
		const section = resume.sections[key as keyof ResumeData["sections"]];
		const prominent = profile.sections.prominent.includes(key);
		const name = key;
		if (section.hidden && section.items.some((item) => !item.hidden)) {
			add({
				code: "section-hidden",
				severity: "consider",
				topic: "sections",
				path: `/sections/${key}/hidden`,
				section: key,
				message: (names) =>
					`In ${names}, a ${term} usually has a ${name} section, and yours is hidden. You can show it again.`,
				proposal: setSectionHiddenProposal(
					resume,
					key,
					false,
					[market],
					`A ${name} section is expected in ${placeName(market)}.`,
				),
			});
			continue;
		}
		const severity: MarketFindingSeverity = prominent || key === "skills" ? "info" : "consider";
		const empty = section.items.length === 0;
		add({
			code: "section-missing",
			severity,
			topic: "sections",
			path: `/sections/${key}`,
			section: key,
			message: (names) =>
				`In ${names}, a ${term} usually has a ${name} section${prominent ? ", and readers look for it early" : ""}. Add it only if you have something true to put in it.`,
			question: QUESTIONS[key] ?? `What would you like to say in your ${name} section?`,
			...(empty && !section.hidden
				? {
						proposal: addDraftEntryProposal(
							resume,
							key,
							[market],
							`A ${name} section is usual in ${placeName(market)}.`,
							newId,
						),
					}
				: {}),
		});
	}

	// Titles (English documents only; the engine never translates).
	if (english) {
		for (const key of Object.keys(profile.sections.titles) as MarketSectionKey[]) {
			if (key !== "summary" && visibleItems(resume, key).length === 0) continue;
			if (key === "summary" && (resume.summary.hidden || blockText(resume.summary.content) === "")) continue;
			const current = effectiveTitle(resume, key, options.defaultSectionTitle);
			if (!current || !isKnownEnglishTitle(current) || titleAccepted(profile, key, current)) continue;
			const preferred = profile.sections.titles[key]?.preferred;
			if (!preferred) continue;
			add({
				code: "section-title",
				severity: "consider",
				topic: "sections",
				path: key === "summary" ? "/summary/title" : `/sections/${key}/title`,
				section: key,
				group: `section-title:${key}`,
				message: (names) =>
					`In ${names}, this section is usually called "${preferred}" rather than "${current}". Only the heading changes.`,
				proposal: setSectionTitleProposal(
					resume,
					key,
					preferred,
					[market],
					`"${preferred}" is the usual heading in ${placeName(market)}.`,
				),
			});
		}
	}

	// Order: experience vs education, and sections readers look for early.
	const order = desiredOrder(profile, stage);
	const proposal = reorderSectionsProposal(
		resume,
		order,
		[market],
		`This is the usual section order in ${placeName(market)}.`,
	);
	if (proposal && orderMatters(resume, order, profile))
		add({
			code: "section-order",
			severity: "consider",
			topic: "sections",
			path: "/metadata/layout/pages",
			group: "section-order",
			message: (names) =>
				`In ${names}, ${stage === "student" ? "students usually lead with Education" : "experienced people usually lead with Experience"}${profile.sections.prominent.length > 0 ? ", with Languages near the top" : ""}. Reordering keeps every section and only moves them within their column.`,
			proposal,
		});
}

const QUESTIONS: Partial<Record<MarketSectionKey, string>> = {
	languages: "Which languages do you speak, and how well (for example B2 or conversational)?",
	skills: "Which skills would you like a reader to see first?",
	education: "Where did you study, and what did you complete?",
	experience: "Where have you worked, interned or volunteered? Any of it counts.",
};

function orderMatters(resume: ResumeData, order: readonly MarketSectionKey[], profile: MarketResumeProfile): boolean {
	const index = (list: readonly string[], key: string) => list.indexOf(key);
	const present = (key: MarketSectionKey) => visibleItems(resume, key).length > 0;
	for (const page of resume.metadata.layout.pages)
		for (const column of [page.main, page.sidebar]) {
			const wantEducationFirst = index(order, "education") < index(order, "experience");
			const education = index(column, "education");
			const experience = index(column, "experience");
			if (
				present("education") &&
				present("experience") &&
				education >= 0 &&
				experience >= 0 &&
				education < experience !== wantEducationFirst
			)
				return true;
			for (const key of profile.sections.prominent) {
				const at = index(column, key);
				if (at < 0 || !present(key)) continue;
				if (
					["interests", "references", "publications"].some(
						(late) => index(column, late) >= 0 && index(column, late) < at,
					)
				)
					return true;
			}
		}
	return false;
}

// --- contact -----------------------------------------------------------------------------------------------------

function contactDrafts(resume: ResumeData, profile: MarketResumeProfile, add: Add) {
	const market = profile.country;
	const { phone, location } = resume.basics;
	if (phone.trim() === "" && rank(profile.contact.phone) >= rank("expected"))
		add({
			code: "contact-phone",
			severity: "consider",
			topic: "contact",
			path: "/basics/phone",
			section: "basics",
			message: (names) =>
				`In ${names}, a phone number is expected on a ${profile.documentTerm.english}, and yours has none.`,
			question: "What phone number should employers use? Include the country code if they may call from abroad.",
		});
	if (location.trim() === "" && rank(profile.contact.city) >= rank("expected"))
		add({
			code: "contact-city",
			severity: "consider",
			topic: "contact",
			path: "/basics/location",
			section: "basics",
			message: (names) =>
				`In ${names}, the contact line usually names your city (a street address isn't needed), and yours is blank.`,
			question: "Which city should the contact line show?",
		});
	if (profile.contact.fullAddress === "discouraged" && ADDRESS.test(location))
		add({
			code: "contact-address",
			severity: "consider",
			topic: "contact",
			path: "/basics/location",
			section: "basics",
			key: `contact-address|${market}`,
			message: (names) =>
				`In ${names}, a city and region are enough; a street address isn't expected and shares more than needed. You can edit it in Write.`,
		});
}

// --- merging, conflicts, order -----------------------------------------------------------------------------------

function finish(drafts: Draft[], countries: readonly string[], includeInfo: boolean): MarketFinding[] {
	const merged = new Map<string, Draft & { markets: string[] }>();
	for (const draft of drafts) {
		const existing = merged.get(draft.key);
		if (existing) {
			if (!existing.markets.includes(draft.market)) existing.markets.push(draft.market);
		} else merged.set(draft.key, { ...draft, markets: [draft.market] });
	}
	const findings: MarketFinding[] = [...merged.values()].map((draft) => {
		const markets = countries.filter((country) => draft.markets.includes(country));
		return {
			id: `mf_${fnv1a(draft.key).toString(36)}`,
			code: draft.code,
			severity: draft.severity,
			path: draft.path,
			...(draft.section ? { section: draft.section } : {}),
			message: draft.message(placeNames(markets)),
			...(draft.question ? { question: draft.question } : {}),
			markets,
			...(draft.proposal ? { proposal: draft.proposal } : {}),
		};
	});

	// Findings from different countries whose proposals change the same thing in different ways.
	const groupOf = new Map([...merged.values()].map((draft) => [`mf_${fnv1a(draft.key).toString(36)}`, draft.group]));
	const conflicts: MarketFinding[] = [];
	const byGroup = new Map<string, MarketFinding[]>();
	for (const finding of findings) {
		const group = groupOf.get(finding.id);
		if (group && finding.proposal) byGroup.set(group, [...(byGroup.get(group) ?? []), finding]);
	}
	for (const [group, members] of byGroup) {
		const clashing = members.filter((member) =>
			members.some(
				(other) => other !== member && other.path === member.path && other.proposal?.id !== member.proposal?.id,
			),
		);
		if (clashing.length === 0) continue;
		for (const member of clashing) {
			const others = clashing
				.filter((other) => other !== member && other.path === member.path)
				.map((other) => other.id);
			if (others.length > 0) member.conflictsWith = others;
		}
		const markets = countries.filter((country) => clashing.some((member) => member.markets.includes(country)));
		const topic = group.split(":")[0] ?? group;
		const subject =
			(
				{
					"page-format": "the paper size",
					"date-format": "the date style",
					spelling: "the spelling",
					"section-title": "a section's name",
					"section-order": "the section order",
				} as Record<string, string>
			)[topic] ?? "a setting";
		conflicts.push({
			id: `mf_${fnv1a(`conflict|${group}`).toString(36)}`,
			code: "conflict",
			severity: "info",
			path: clashing[0]?.path ?? "/",
			message: `${placeNames(markets)} disagree about ${subject}, so one resume can't match them all. Accept the suggestion for the country you're applying to now, or keep a separate copy of the resume for each country.`,
			markets,
		});
	}
	const all = [...findings, ...conflicts].filter((finding) => includeInfo || finding.severity !== "info");
	const topicOf = new Map([...merged.values()].map((draft) => [`mf_${fnv1a(draft.key).toString(36)}`, draft.topic]));
	const topicRank = (finding: MarketFinding) => {
		const topic = finding.code === "conflict" ? "conflict" : (topicOf.get(finding.id) ?? "scope");
		const at = TOPICS.indexOf(topic);
		return at < 0 ? TOPICS.length : at;
	};
	return all.toSorted(
		(a, b) =>
			SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
			topicRank(a) - topicRank(b) ||
			(a.path < b.path ? -1 : a.path > b.path ? 1 : 0) ||
			(a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
	);
}
