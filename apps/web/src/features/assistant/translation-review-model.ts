import type { PassageLabels, ProposalTarget } from "@reactive-resume/resume/proposals";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { applyTo, collectPassages, readTarget, replaceBlockText, writeTarget } from "@reactive-resume/resume/proposals";

/**
 * A translation done by hand, line against line, with a check that the things that must not change didn't: names,
 * employers, schools, technologies and numbers. It says nothing about whether the translation is any good.
 */
export type TranslationRow = {
	key: string;
	label: string;
	source: string;
	target: string;
	multiline: boolean;
	/** False when the line couldn't be placed: the same paragraph appears twice in its field. */
	write: (draft: ResumeData, value: string) => boolean;
};

type Entry = Record<string, unknown> & { id: string };

const SHORT_FIELDS: Record<string, readonly string[]> = {
	experience: ["position"],
	education: ["degree", "area"],
	volunteer: [],
	projects: [],
};

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** Rows present in both resumes: the headline, short titles, and every paragraph or bullet, matched by position. */
export function translationRows(
	source: ResumeData,
	copy: ResumeData,
	labels: PassageLabels,
	fieldLabels: Record<string, string>,
): TranslationRow[] {
	const rows: TranslationRow[] = [];
	if (source.basics.headline.trim())
		rows.push({
			key: "headline",
			label: fieldLabels.headline ?? "headline",
			source: source.basics.headline,
			target: copy.basics.headline,
			multiline: false,
			write: (draft, value) => {
				draft.basics.headline = value;
				return true;
			},
		});

	for (const [sectionId, fields] of Object.entries(SHORT_FIELDS)) {
		const section = (data: ResumeData) => data.sections[sectionId as keyof ResumeData["sections"]].items as unknown[];
		for (const item of section(source) as Entry[]) {
			const other = (section(copy) as Entry[]).find((entry) => entry.id === item.id);
			if (!other || item.hidden) continue;
			for (const field of fields) {
				if (!text(item[field]).trim()) continue;
				rows.push({
					key: `${sectionId}|${item.id}|${field}`,
					label: `${labels.sectionTitle(sectionId)} · ${fieldLabels[field] ?? field}`,
					source: text(item[field]),
					target: text(other[field]),
					multiline: false,
					write: (draft, value) => {
						const entry = (section(draft) as Entry[]).find((candidate) => candidate.id === item.id);
						if (entry) entry[field] = value;
						return Boolean(entry);
					},
				});
			}
		}
	}

	const place = (target: ProposalTarget) =>
		[target.sectionId, target.itemId ?? "", target.roleId ?? "", target.field].join("|");
	const indexed = (data: ResumeData) => {
		const seen = new Map<string, number>();
		return collectPassages(data, labels).map((passage) => {
			const at = place(passage.target);
			const index = seen.get(at) ?? 0;
			seen.set(at, index + 1);
			return { key: `${at}|${index}`, passage };
		});
	};
	const translated = new Map(indexed(copy).map((entry) => [entry.key, entry.passage]));
	for (const { key, passage } of indexed(source)) {
		const other = translated.get(key);
		if (!other) continue;
		rows.push({
			key,
			label: passage.location.replaceAll(" · ", " › "),
			source: passage.text,
			target: other.text,
			multiline: true,
			write: (draft, value) => {
				const current = readTarget(draft, other.target);
				const next = applyTo(current, { before: other.html, after: replaceBlockText(other.html, value) });
				if (next !== undefined) writeTarget(draft, other.target, next);
				return next !== undefined;
			},
		});
	}
	return rows;
}

/** Names that should read the same in any language. */
export function protectedTerms(data: ResumeData): string[] {
	const terms = [
		data.basics.name,
		...data.sections.experience.items.map((item) => item.company),
		...data.sections.education.items.map((item) => item.school),
		...data.sections.projects.items.map((item) => item.name),
		...data.sections.skills.items.flatMap((item) => [item.name, ...item.keywords]),
	];
	// A skill written as an ordinary lowercase phrase ("public speaking") is meant to be translated.
	return [...new Set(terms.map((term) => term.trim()).filter((term) => term.length > 1 && /\p{Lu}|\d/u.test(term)))];
}

/** Digits of any script read as 0-9, so "٢٠٢٤" counts as "2024". */
const westernDigits = (value: string) =>
	value.replaceAll(/\p{Nd}/gu, (digit) => {
		const code = digit.codePointAt(0) ?? 0;
		let zero = code;
		// Decimal digits come in runs of ten starting at zero.
		while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && code - zero < 9) zero--;
		return String(code - zero);
	});

const numbers = (value: string) =>
	(westernDigits(value).match(/\d+(?:[.,]\d+)*/g) ?? []).map((number) => number.replaceAll(/[.,]/g, ""));

/** Protected terms and numbers that are in the source line and not in the translated one. */
export function lostInTranslation(source: string, target: string, terms: readonly string[]): string[] {
	const has = (value: string, term: string) => value.toLocaleLowerCase().includes(term.toLocaleLowerCase());
	const kept = numbers(target);
	return [
		...terms.filter((term) => has(source, term) && !has(target, term)),
		...(westernDigits(source).match(/\d+(?:[.,]\d+)*/g) ?? []).filter(
			(number) => !kept.includes(number.replaceAll(/[.,]/g, "")),
		),
	];
}
