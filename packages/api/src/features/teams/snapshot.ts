/**
 * What a reviewer reads: the words of a document, copied when the review is asked for. Contact fields (email, phone,
 * location, website, profiles, photo, a letter's address block) are never copied.
 */
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { ReviewLine } from "@reactive-resume/schema/teams";
import { collectLetterPassages, collectPassages } from "@reactive-resume/resume/proposals";

const place = (n: number, kind: string) => `${kind} ${n}`;
const LABELS = { bullet: (n: number) => place(n, "bullet"), paragraph: (n: number) => place(n, "paragraph") };
const joined = (...parts: (string | undefined)[]) =>
	parts
		.map((part) => part?.trim())
		.filter(Boolean)
		.join(" · ");

/** The entry fields that head an entry, by section. Anything not listed shows only its written text. */
const HEADINGS: Record<string, readonly string[]> = {
	experience: ["position", "company", "period"],
	education: ["degree", "area", "school", "period"],
	projects: ["name", "period"],
	volunteer: ["organization", "period"],
	awards: ["title", "awarder", "date"],
	certifications: ["title", "issuer", "date"],
	publications: ["title", "publisher", "date"],
};

type Entry = Record<string, unknown> & { id: string; hidden?: boolean };

export function resumeLines(data: ResumeData): ReviewLine[] {
	const title = (id: string) => {
		const sections = data.sections as unknown as Record<string, { title?: string }>;
		const own = sections[id]?.title ?? data.customSections.find((section) => section.id === id)?.title;
		return own?.trim() || id.charAt(0).toUpperCase() + id.slice(1);
	};
	const passages = collectPassages(data, {
		...LABELS,
		summary: data.summary.title?.trim() || "Summary",
		sectionTitle: title,
		entryTitle: (_type, entry) => String(entry.company || entry.school || entry.name || entry.title || ""),
	});
	const lines: ReviewLine[] = [];
	const add = (key: string, heading: string, text: string) => {
		if (text.trim()) lines.push({ key, heading, text: text.trim() });
	};
	add("name", "Name", data.basics.name);
	add("headline", "Headline", data.basics.headline);
	const written = (sectionId: string, itemId?: string) => {
		for (const passage of passages)
			if (passage.target.sectionId === sectionId && passage.target.itemId === itemId)
				add(passage.id, passage.location, passage.text);
	};
	written("summary");

	const sections = [
		...Object.entries(data.sections).map(([id, section]) => ({ id, type: id, ...section })),
		...data.customSections,
	] as unknown as { id: string; type: string; hidden: boolean; items: Entry[] }[];
	for (const section of sections) {
		if (section.hidden || section.type === "cover-letter" || section.type === "profiles") continue;
		for (const entry of section.items) {
			if (entry.hidden) continue;
			if (section.type === "skills" || section.type === "languages" || section.type === "interests") {
				const keywords = Array.isArray(entry.keywords) ? (entry.keywords as string[]).join(", ") : "";
				add(`entry:${entry.id}`, title(section.id), joined(String(entry.name || entry.language || ""), keywords));
				continue;
			}
			const head = (HEADINGS[section.type] ?? []).map((field) => String(entry[field] ?? ""));
			add(`entry:${entry.id}`, title(section.id), joined(...head));
			written(section.id, entry.id);
		}
	}
	return lines;
}

export const letterLines = (content: string): ReviewLine[] =>
	collectLetterPassages(content, { ...LABELS, body: "Letter" }).map((passage) => ({
		key: passage.id,
		heading: passage.location,
		text: passage.text,
	}));
