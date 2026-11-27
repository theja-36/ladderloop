/**
 * A letter body assembled from the person's own sentences, and checks on a letter's claims. No model. The template
 * adds no achievement, reason or feeling of its own: what it cannot know is left as a slot in square brackets.
 */
import { mentionsCompany } from "../guide/rules";

export const LETTER_TONES = ["formal", "warm", "direct"] as const;
export const LETTER_LENGTHS = ["short", "standard"] as const;
export type LetterTone = (typeof LETTER_TONES)[number];
export type LetterLength = (typeof LETTER_LENGTHS)[number];

const escape = (text: string) =>
	text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const OPENING: Record<LetterTone, (role: string, company: string) => string> = {
	formal: (role, company) => `I am writing to apply for the position of ${role} at ${company}.`,
	warm: (role, company) => `I'm glad to be applying for the ${role} role at ${company}.`,
	direct: (role, company) => `I'm applying for the ${role} role at ${company}.`,
};
const LEAD_IN: Record<LetterTone, string> = {
	formal: "The following from my experience is relevant to the role:",
	warm: "Here is some of my experience that I think fits the role:",
	direct: "Relevant experience:",
};
const CLOSING: Record<LetterTone, string> = {
	formal: "I would welcome the opportunity to discuss my application. Thank you for your consideration.",
	warm: "I'd love to talk it through. Thank you for reading.",
	direct: "I'd be glad to discuss this. Thank you.",
};

export function composeLetter(input: {
	role: string;
	company: string;
	facts: string[];
	tone: LetterTone;
	length: LetterLength;
}) {
	const { tone, length } = input;
	const facts = input.facts.slice(0, length === "short" ? 2 : 4);
	const role = escape(input.role);
	const company = escape(input.company);
	const parts = [
		`<p>${OPENING[tone](role, company)}</p>`,
		`<p>[Say why ${company}, in one or two sentences of your own]</p>`,
		facts.length
			? `<p>${LEAD_IN[tone]}</p><ul>${facts.map((fact) => `<li><p>${escape(fact)}</p></li>`).join("")}</ul>`
			: "<p>[Describe one thing you have done that matters for this role]</p>",
		...(length === "standard" ? ["<p>[Say what you would like to work on or learn in this role]</p>"] : []),
		`<p>${CLOSING[tone]}</p>`,
	];
	return parts.join("");
}

export type LetterFinding = {
	code: "placeholder" | "unsupported-number" | "other-company" | "company-missing" | "long" | "empty";
	detail: string;
};

export const MAX_LETTER_WORDS = 400;

export const letterText = (html: string) =>
	html
		.replaceAll(/<\/(?:p|li|h[1-6]|div)>|<br\s*\/?>/gi, "\n")
		.replaceAll(/<[^>]*>/g, "")
		.replaceAll("&nbsp;", " ")
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&quot;", '"')
		.replaceAll("&#39;", "'")
		.replaceAll("&amp;", "&")
		.trim();

const NUMBER = /\d+(?:[.,]\d+)*\s?%?/g;
const normal = (value: string) => value.replaceAll(/[\s,]/g, "");

export function checkLetter(input: {
	html: string;
	company: string | null;
	/** Everything that may back a claim: the person's facts and resume, and the posting. */
	sources: string[];
	/** Employers on the person's other applications. */
	otherCompanies: string[];
}): LetterFinding[] {
	const text = letterText(input.html);
	if (!text) return [{ code: "empty", detail: "" }];
	const findings: LetterFinding[] = [];
	for (const slot of text.match(/\[[^\]\n]{2,200}\]/g) ?? []) findings.push({ code: "placeholder", detail: slot });
	const known = new Set(input.sources.flatMap((source) => source.match(NUMBER) ?? []).map(normal));
	for (const number of new Set((text.match(NUMBER) ?? []).map(normal)))
		if (!known.has(number)) findings.push({ code: "unsupported-number", detail: number });
	const company = input.company?.trim();
	for (const other of new Set(input.otherCompanies))
		if (other.trim().toLowerCase() !== company?.toLowerCase() && mentionsCompany(text, other))
			findings.push({ code: "other-company", detail: other });
	if (company && !mentionsCompany(text, company)) findings.push({ code: "company-missing", detail: company });
	const words = text.split(/\s+/).length;
	if (words > MAX_LETTER_WORDS) findings.push({ code: "long", detail: String(words) });
	return findings.slice(0, 30);
}
