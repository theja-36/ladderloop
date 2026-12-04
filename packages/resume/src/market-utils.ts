import type { MarketCustomFieldRemovalProposal, MarketPatchProposal, MarketTextProposal } from "./market-proposal";
import type { Proposal } from "./proposals";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { CareerStage, MarketResumeProfile, MarketSectionKey } from "@reactive-resume/schema/resume/market-profile";
import { readLegacyDates } from "@reactive-resume/schema/resume/dates";
import {
	DEFAULT_ENGLISH_SECTION_TITLES,
	MARKET_RESUME_PROFILES,
	marketResumeProfileFor,
	marketSectionKeySchema,
} from "@reactive-resume/schema/resume/market-profile";
import { countryName } from "@reactive-resume/utils/region";
import { marketProposalId, replaceOperations } from "./market-proposal";
import { blockText } from "./proposals";

type Pages = ResumeData["metadata"]["layout"]["pages"];
type Entry = Record<string, unknown> & { id?: string; hidden?: boolean };

export const isEnglish = (resume: ResumeData) => resume.metadata.page.locale.toLowerCase().startsWith("en");

/** Up to three distinct, uppercase target countries, in the order given (D-009: at most three). */
export function normalizeTargets(countries: readonly string[] | null | undefined): string[] {
	const seen: string[] = [];
	for (const raw of countries ?? []) {
		const code = raw.trim().toUpperCase();
		if (code && !seen.includes(code)) seen.push(code);
	}
	return seen.slice(0, 3);
}

export const profilesFor = (countries: readonly string[]): MarketResumeProfile[] =>
	countries.flatMap((country) => marketResumeProfileFor(country) ?? []);

const THE = new Set(["US", "GB", "NL", "AE"]);
const THE_NAMES: Record<string, string> = {
	US: "the United States",
	GB: "the United Kingdom",
	NL: "the Netherlands",
	AE: "the United Arab Emirates",
};
export const placeName = (code: string) => (THE.has(code) ? (THE_NAMES[code] ?? code) : countryName(code, "en"));
export const placeNames = (codes: readonly string[]) =>
	new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(codes.map(placeName));

// --- sections ----------------------------------------------------------------------------------------------------

type SectionLike = { hidden: boolean; items: Entry[]; title: string };

/** Visible (not hidden) entries of a section, from the built-in section and any custom section of that type. */
export function visibleItems(resume: ResumeData, key: MarketSectionKey): Entry[] {
	if (key === "summary") return [];
	const builtin = (resume.sections as unknown as Record<string, SectionLike | undefined>)[key];
	const items: Entry[] = builtin && !builtin.hidden ? builtin.items.filter((item) => !item.hidden) : [];
	for (const section of resume.customSections)
		if ((section.type as string) === key && !section.hidden)
			items.push(...(section.items as unknown as Entry[]).filter((item) => !item.hidden));
	return items;
}

export const hasBuiltinSection = (key: MarketSectionKey) => key !== "summary";

/** The section's title as the page would print it in English, or undefined when it can't be known. */
export function effectiveTitle(
	resume: ResumeData,
	key: MarketSectionKey,
	resolve?: (key: MarketSectionKey) => string | undefined,
): string | undefined {
	const own = (
		key === "summary" ? resume.summary.title : resume.sections[key as keyof ResumeData["sections"]]?.title
	)?.trim();
	if (own) return own;
	const resolved = resolve?.(key)?.trim();
	if (resolved) return resolved;
	return isEnglish(resume) ? DEFAULT_ENGLISH_SECTION_TITLES[key] : undefined;
}

const KNOWN_TITLES = new Set<string>(
	[
		...Object.values(DEFAULT_ENGLISH_SECTION_TITLES),
		...MARKET_RESUME_PROFILES.flatMap((profile) =>
			Object.values(profile.sections.titles).flatMap((rule) => [rule.preferred, ...rule.accepted]),
		),
	].map((value) => value.toLowerCase()),
);
export const isKnownEnglishTitle = (value: string) => KNOWN_TITLES.has(value.trim().toLowerCase());
export const titleAccepted = (profile: MarketResumeProfile, key: MarketSectionKey, value: string) => {
	const rule = profile.sections.titles[key];
	if (!rule) return true;
	return [rule.preferred, ...rule.accepted].some((title) => title.toLowerCase() === value.trim().toLowerCase());
};
export const sectionKeys = marketSectionKeySchema.options;

// --- career stage ------------------------------------------------------------------------------------------------

const yearOf = (value: string | null | undefined) => {
	const year = Number((value ?? "").slice(0, 4));
	return Number.isInteger(year) && year > 1950 ? year : undefined;
};

/**
 * A cautious guess at the stage from the resume alone: "student" while a visible education entry is ongoing or
 * expected, "experienced" with more than three years since the earliest dated experience, otherwise "early". The
 * person's own choice (`careerStage`) always wins; this only decides which budgets and orders the checks use.
 */
export function inferCareerStage(resume: ResumeData, now: Date = new Date()): CareerStage {
	const locale = resume.metadata.page.locale;
	const ongoing = visibleItems(resume, "education").some((item) => {
		const dates = (item.dates ?? readLegacyDates(String(item.period ?? ""), { locale, single: false })) as {
			present?: boolean;
			expected?: boolean;
		};
		return dates.present === true || dates.expected === true;
	});
	if (ongoing) return "student";
	const years: number[] = [];
	for (const item of visibleItems(resume, "experience")) {
		for (const entry of [item, ...((item.roles as Entry[] | undefined) ?? [])]) {
			const dates = (entry.dates ?? readLegacyDates(String(entry.period ?? ""), { locale, single: false })) as {
				start?: string | null;
			};
			const year = yearOf(dates.start);
			if (year) years.push(year);
		}
	}
	if (years.length === 0) return "early";
	return now.getUTCFullYear() - Math.min(...years) > 3 ? "experienced" : "early";
}

// --- words -------------------------------------------------------------------------------------------------------

const SKIP_KEYS = new Set([
	"id",
	"hidden",
	"url",
	"link",
	"icon",
	"iconColor",
	"dates",
	"website",
	"level",
	"columns",
	"showHeading",
	"keepTogether",
	"startOnNewPage",
	"keywordLayout",
	"layout",
	"type",
]);

const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
const countWords = (text: string) => {
	let count = 0;
	for (const part of segmenter.segment(text)) if (part.isWordLike) count++;
	return count;
};

function wordsIn(value: unknown, key = ""): number {
	if (typeof value === "string") return SKIP_KEYS.has(key) ? 0 : countWords(blockText(value));
	if (Array.isArray(value)) return value.reduce<number>((total, item) => total + wordsIn(item), 0);
	if (value && typeof value === "object") {
		if ((value as Entry).hidden === true) return 0;
		return Object.entries(value).reduce((total, [name, item]) => total + wordsIn(item, name), 0);
	}
	return 0;
}

/** Words the printed resume carries: header text, a visible summary and the visible entries of visible sections. */
export function resumeWordCount(resume: ResumeData): number {
	const { basics, summary } = resume;
	let total = wordsIn(basics.headline) + wordsIn(basics.location) + wordsIn(basics.phone) + wordsIn(basics.email);
	for (const field of basics.customFields) total += wordsIn(field.text);
	if (!summary.hidden) total += wordsIn(summary.content);
	for (const section of Object.values(resume.sections)) if (!section.hidden) total += wordsIn(section.items);
	for (const section of resume.customSections) if (!section.hidden) total += wordsIn(section.items);
	return total;
}

export const summaryWordCount = (resume: ResumeData) =>
	resume.summary.hidden ? 0 : countWords(blockText(resume.summary.content));

// --- layout ------------------------------------------------------------------------------------------------------

export const desiredOrder = (profile: MarketResumeProfile, stage: CareerStage): MarketSectionKey[] =>
	stage === "student" ? profile.sections.order.student : profile.sections.order.experienced;

/**
 * Orders the listed sections of one column by the market's order, in the slots those sections already hold. Custom
 * sections and sections the market has no opinion about keep their place, and nothing leaves the column.
 */
export function orderColumn(ids: readonly string[], order: readonly MarketSectionKey[]): string[] {
	const rank = (id: string) => order.indexOf(id as MarketSectionKey);
	const slots = ids.flatMap((id, index) => (rank(id) >= 0 ? [index] : []));
	const sorted = slots.map((slot) => ids[slot] as string).toSorted((a, b) => rank(a) - rank(b));
	const next = [...ids];
	for (const [position, slot] of slots.entries()) next[slot] = sorted[position] as string;
	return next;
}

export function orderedPages(pages: Pages, order: readonly MarketSectionKey[]): Pages {
	return pages.map((page) => ({
		...page,
		main: orderColumn(page.main, order),
		sidebar: orderColumn(page.sidebar, order),
	}));
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// --- proposal builders -------------------------------------------------------------------------------------------

const patch = (
	label: string,
	why: string,
	markets: readonly string[],
	ops: { operations: MarketPatchProposal["operations"]; inverse: MarketPatchProposal["inverse"] },
): MarketPatchProposal => ({
	kind: "patch",
	id: marketProposalId(ops.operations),
	label,
	why,
	markets: [...markets],
	...ops,
	removesContent: false,
});

export function hidePhotoProposal(resume: ResumeData, markets: readonly string[], why: string) {
	return patch("Hide the photo", why, markets, replaceOperations("/picture/hidden", resume.picture.hidden, true));
}

export function setPageFormatProposal(
	resume: ResumeData,
	format: "a4" | "letter",
	markets: readonly string[],
	why: string,
) {
	const label = format === "letter" ? "Use US Letter paper" : "Use A4 paper";
	return patch(label, why, markets, replaceOperations("/metadata/page/format", resume.metadata.page.format, format));
}

export function setDateFormatProposal(
	resume: ResumeData,
	format: "short" | "long" | "numeric" | "iso",
	markets: readonly string[],
	why: string,
) {
	const labels = { short: "Mar 2022", long: "March 2022", numeric: "03/2022", iso: "2022-03" } as const;
	return patch(
		`Print dates like ${labels[format]}`,
		why,
		markets,
		replaceOperations("/metadata/page/dateFormat", resume.metadata.page.dateFormat, format),
	);
}

export function setSectionTitleProposal(
	resume: ResumeData,
	key: MarketSectionKey,
	to: string,
	markets: readonly string[],
	why: string,
) {
	const path = key === "summary" ? "/summary/title" : `/sections/${key}/title`;
	const before =
		key === "summary" ? resume.summary.title : (resume.sections[key as keyof ResumeData["sections"]]?.title ?? "");
	return patch(`Rename the section to "${to}"`, why, markets, replaceOperations(path, before, to));
}

export function setSectionHiddenProposal(
	resume: ResumeData,
	key: MarketSectionKey,
	hidden: boolean,
	markets: readonly string[],
	why: string,
) {
	const path = key === "summary" ? "/summary/hidden" : `/sections/${key}/hidden`;
	const before =
		key === "summary" ? resume.summary.hidden : (resume.sections[key as keyof ResumeData["sections"]]?.hidden ?? false);
	return patch(hidden ? "Hide the section" : "Show the section", why, markets, replaceOperations(path, before, hidden));
}

/** The reorder, or undefined when every column already follows the market's order. */
export function reorderSectionsProposal(
	resume: ResumeData,
	order: readonly MarketSectionKey[],
	markets: readonly string[],
	why: string,
) {
	const pages = resume.metadata.layout.pages;
	const next = orderedPages(pages, order);
	if (sameJson(pages, next)) return undefined;
	return patch(
		"Put the sections in the usual order",
		why,
		markets,
		replaceOperations("/metadata/layout/pages", pages, next),
	);
}

export function removeCustomFieldProposal(
	resume: ResumeData,
	fieldId: string,
	markets: readonly string[],
	why: string,
): MarketCustomFieldRemovalProposal | undefined {
	const index = resume.basics.customFields.findIndex((field) => field.id === fieldId);
	const field = resume.basics.customFields[index];
	if (!field) return undefined;
	return {
		kind: "custom-field-removal",
		id: marketProposalId(["custom-field-removal", fieldId, field.text]),
		label: "Take this off the resume",
		why,
		markets: [...markets],
		fieldId,
		text: field.text,
		index,
		field: structuredClone(field),
		removesContent: true,
	};
}

export function textProposal(proposal: Proposal, markets: readonly string[], label: string): MarketTextProposal {
	return {
		kind: "text",
		id: marketProposalId(["text", proposal.target, proposal.before, proposal.after]),
		label,
		why: proposal.why,
		markets: [...markets],
		proposal,
		removesContent: false,
	};
}

export { sameJson };
