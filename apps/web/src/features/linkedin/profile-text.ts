import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { collectPassages } from "@reactive-resume/resume/proposals";

/**
 * LinkedIn profile text put together from one resume, with no model: every sentence is one the resume already has.
 * The limits are the ones commonly published for these fields; LinkedIn can change them.
 */
export const PROFILE_LIMITS = { headline: 220, about: 2600, note: 300 } as const;

export type RoleText = {
	id: string;
	title: string;
	lines: string[];
	/** No line has a figure in it. Worth adding one only if the person has a true one. */
	noNumbers: boolean;
	/** Lines written about "I" read differently from resume lines. */
	firstPerson: boolean;
};

export type ProfileText = { headlines: string[]; about: string; roles: RoleText[] };

const labels = {
	summary: "summary",
	sectionTitle: (id: string) => id,
	entryTitle: () => "",
	bullet: (n: number) => String(n),
	paragraph: (n: number) => String(n),
};

const cut = (value: string, max: number) => {
	if (value.length <= max) return value;
	const short = value.slice(0, max - 1);
	return `${short.slice(0, Math.max(short.lastIndexOf(" "), 1)).trimEnd()}…`;
};

const joined = (parts: (string | undefined)[], separator: string) =>
	parts
		.map((part) => part?.trim())
		.filter(Boolean)
		.join(separator);

export function profileText(data: ResumeData, text: { skills: string; recent: string }): ProfileText {
	const shown = <Item extends { hidden: boolean }>(items: Item[]) => items.filter((item) => !item.hidden);
	const skills = shown(data.sections.skills.items)
		.map((item) => item.name.trim())
		.filter(Boolean);
	const top = skills.slice(0, 3).join(" · ");
	const [job] = shown(data.sections.experience.items);
	const [school] = shown(data.sections.education.items);
	const position = job?.position.trim() || job?.roles[0]?.position.trim();
	const headlines = [
		data.basics.headline.trim(),
		position ? joined([position, top], " | ") : "",
		school ? joined([joined([school.degree, school.area], " "), school.school, top], " | ") : "",
	]
		.filter(Boolean)
		.map((line) => cut(line, PROFILE_LIMITS.headline));

	const passages = collectPassages(data, labels);
	const roles = shown(data.sections.experience.items).map((item) => {
		const lines = passages
			.filter(({ target }) => target.sectionId === "experience" && target.itemId === item.id)
			.map((passage) => passage.text);
		return {
			id: item.id,
			title: joined([item.position || item.roles[0]?.position, item.company], ", "),
			lines,
			noNumbers: lines.length > 0 && !lines.some((line) => /\d/.test(line)),
			firstPerson: lines.some((line) => /\bI\b|\bmy\b/i.test(line)),
		};
	});

	const summary = passages
		.filter(({ target }) => target.sectionId === "summary")
		.map((passage) => passage.text)
		.join("\n\n");
	const recent = roles
		.flatMap((role) => (role.lines[0] ? [`• ${role.title}: ${role.lines[0]}`] : []))
		.slice(0, 3)
		.join("\n");
	const about = joined(
		[
			summary,
			recent && `${text.recent}\n${recent}`,
			skills.length > 0 ? `${text.skills} ${skills.slice(0, 12).join(", ")}` : "",
		],
		"\n\n",
	);
	return { headlines: [...new Set(headlines)], about: cut(about, PROFILE_LIMITS.about), roles };
}

/** A person's own profile address: https, linkedin.com, /in/<name>. Returns it without tracking parts, or null. */
export function linkedInProfileUrl(value: string): string | null {
	const trimmed = value.trim();
	if (!trimmed) return null;
	let url: URL;
	try {
		url = new URL(/^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
	} catch {
		return null;
	}
	const host = url.hostname.toLowerCase();
	if (url.protocol !== "https:" || url.username || url.port) return null;
	if (host !== "linkedin.com" && !/^(?:[a-z]{2,3}|www)\.linkedin\.com$/.test(host)) return null;
	const match = /^\/in\/([^/]{3,100})\/?$/.exec(url.pathname);
	return match ? `https://www.linkedin.com/in/${match[1]}` : null;
}
