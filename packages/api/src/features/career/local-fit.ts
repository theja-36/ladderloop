/**
 * Checks a posting's requirements against a person's own facts, stories and resume by shared words, with no model.
 * It reuses the job-description matcher, so spelling variants and common aliases count. A shared word is not proof
 * that someone has a skill, and an absent word is not proof that they lack it: the screen says so.
 */
import type { SavedItemData } from "@reactive-resume/schema/career";
import { matchJobDescription } from "@reactive-resume/resume/ats-pdf";
import { MAX_REQUIREMENTS, postingRequirements } from "@reactive-resume/utils/posting-requirements";

export { MAX_REQUIREMENTS, postingRequirements };

export type Evidence = { text: string; factId?: string };
export type PostingContext = { company: string; role: string; location?: string | null };
export type CheckedRequirement = Extract<SavedItemData, { kind: "fit" }>["requirements"][number];

/** The share of a requirement's weighted terms that must be found before it reads as supported. */
export const SUPPORTED_AT = 0.6;

/** Words about temperament. A resume not repeating them says nothing, so such a line is left to the person. */
const TEMPERAMENT =
	/\b(?:attitude|mindset|passion\w*|motivat\w+|enthusias\w+|self[- ]starter|team[- ]player|can[- ]do|proactive|curio\w+|eager\w*|energ\w+)\b/i;

/** Markdown from a resume, one claim per line, without the markup. */
export function resumeLines(markdown: string): string[] {
	return markdown
		.split(/\r?\n/)
		.map((line) =>
			line
				.replace(/^\s*(?:#+|[-*>])\s*/, "")
				.replaceAll(/\[([^\]]*)\]\([^)]*\)/g, "$1")
				.replaceAll(/[*_`]/g, "")
				.trim(),
		)
		.filter((line) => line.length > 2)
		.slice(0, 300);
}

function termsOf(line: string, text: string, posting: PostingContext) {
	return matchJobDescription({
		jobDescription: `Requirements\n- ${line}`,
		resumeText: text,
		company: posting.company,
		location: posting.location ?? undefined,
		role: posting.role,
	}).terms;
}

const quote = (text: string) => (text.length > 280 ? `${text.slice(0, 277)}…` : text);

/**
 * Each requirement with what supports it. A line with no checkable term ("a can-do attitude") is counted separately
 * for the person to judge, never marked missing.
 */
export function checkRequirements(lines: string[], evidence: Evidence[], posting: PostingContext) {
	const requirements: CheckedRequirement[] = [];
	const unchecked: string[] = [];
	for (const line of lines.slice(0, MAX_REQUIREMENTS)) {
		const wanted = termsOf(line, "", posting);
		if (!wanted.length || (TEMPERAMENT.test(line) && !wanted.some((term) => term.skill))) {
			unchecked.push(line);
			continue;
		}
		const found = new Set<string>();
		const matches = evidence
			.map((item) => {
				const hit = termsOf(line, item.text, posting).filter((term) => term.resumeCount > 0);
				for (const term of hit) found.add(term.term);
				return { item, weight: hit.reduce((total, term) => total + term.weight, 0) };
			})
			.filter((match) => match.weight > 0)
			// A saved fact wins a tie with a resume line: it is what the person confirmed.
			.sort((a, b) => b.weight - a.weight || Number(Boolean(b.item.factId)) - Number(Boolean(a.item.factId)));
		const total = wanted.reduce((sum, term) => sum + term.weight, 0);
		const covered = wanted.filter((term) => found.has(term.term)).reduce((sum, term) => sum + term.weight, 0);
		requirements.push({
			text: line,
			origin: "posting",
			status: covered / total >= SUPPORTED_AT ? "supported" : covered > 0 ? "partial" : "missing",
			evidence: matches[0] ? quote(matches[0].item.text) : "",
			factIds: matches.flatMap((match) => (match.item.factId ? [match.item.factId] : [])).slice(0, 3),
			missingTerms: wanted
				.filter((term) => term.skill && !found.has(term.term))
				.map((term) => term.term)
				.slice(0, 10),
		});
	}
	return { requirements, unchecked };
}
