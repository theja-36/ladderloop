import type { AutopilotProposal, AutopilotQuestion } from "@reactive-resume/schema/autopilot";
import type { ListingView } from "@reactive-resume/schema/listings";
import { generateId } from "@reactive-resume/utils/string";
import { checkRequirements, postingRequirements, resumeLines, type Evidence } from "../career/local-fit";
import { composeLetter, letterText } from "../cover-letters/compose";

/**
 * Drafts without a model. Everything is built from the person's confirmed career facts and resume lines: a sentence
 * the person did not write or confirm is never added. What cannot be known (why this employer, an achievement the
 * records do not show) stays a [bracketed blank] with a question for the person.
 */

export type DraftFact = { id: string; text: string };
export type LocalDraft = {
	proposals: AutopilotProposal[];
	questions: AutopilotQuestion[];
	/** Requirements of the posting the person's records do not show yet; asked about, never assumed. */
	missingCount: number;
};

const escapeHtml = (value: string) =>
	value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export const REASON_BLANK = (company: string) => `[Say why ${company}, in one or two sentences of your own]`;
export const EXPERIENCE_BLANK = "[Describe one thing you have done that matters for this role]";

export function localDraft(input: {
	listing: Pick<ListingView, "title" | "company" | "description" | "city" | "country">;
	facts: DraftFact[];
	resumeMarkdown: string | null;
}): LocalDraft {
	const { listing } = input;
	const evidence: Evidence[] = [
		...input.facts.map((fact) => ({ text: fact.text, factId: fact.id })),
		...(input.resumeMarkdown ? resumeLines(input.resumeMarkdown).map((text) => ({ text })) : []),
	];
	const place = [listing.city, listing.country].filter(Boolean).join(", ") || null;
	const requirementLines = postingRequirements(listing.description);
	const { requirements } = checkRequirements(requirementLines, evidence, {
		company: listing.company,
		role: listing.title,
		location: place,
	});

	const supported = requirements.filter((entry) => entry.status !== "missing" && entry.evidence);
	const missing = requirements.filter((entry) => entry.status === "missing");
	// The letter's lines are the person's own words: the best-matching confirmed fact or resume line per requirement.
	const letterFacts = [...new Set(supported.map((entry) => entry.evidence))].slice(0, 2);
	const factIds = [...new Set(supported.flatMap((entry) => entry.factIds))].slice(0, 6);

	const html = composeLetter({
		role: listing.title,
		company: listing.company,
		facts: letterFacts,
		tone: "direct",
		length: "short",
	});
	const questions: AutopilotQuestion[] = [];
	if (html.includes(escapeHtml(REASON_BLANK(listing.company))))
		questions.push({
			id: generateId(),
			kind: "letter-reason",
			text: `Why do you want to work at ${listing.company}? One or two sentences in your own words fill the blank in the letter.`,
			answered: false,
			blocking: false,
		});
	if (html.includes(EXPERIENCE_BLANK))
		questions.push({
			id: generateId(),
			kind: "letter-experience",
			text: "Describe one thing you have done that matters for this role. Your saved facts did not match what the posting asks for.",
			answered: false,
			blocking: false,
		});

	const proposals: AutopilotProposal[] = [
		{
			id: generateId(),
			kind: "cover-letter",
			status: "pending",
			title: `Cover letter for ${listing.title} at ${listing.company}`,
			body: letterText(html),
			html,
			factIds,
			origin: "local",
			resumeId: null,
			threadId: null,
		},
	];

	const lines = [
		...supported
			.slice(0, 5)
			.map(
				(entry) =>
					`The posting asks: ${entry.text}\nYour records already show: ${entry.evidence}\nSuggestion: put this nearer the top of your resume.`,
			),
		...missing
			.slice(0, 3)
			.map(
				(entry) =>
					`The posting asks: ${entry.text}\nYour records do not show this yet. Add it only if it is true; otherwise leave it out.`,
			),
	];
	if (lines.length)
		proposals.push({
			id: generateId(),
			kind: "resume-tailoring",
			status: "pending",
			title: "Resume: lead with what this posting asks for",
			body: lines.join("\n\n"),
			html: null,
			factIds,
			origin: "local",
			resumeId: null,
			threadId: null,
		});
	return { proposals, questions, missingCount: missing.length };
}

/** Puts the person's own sentence into a blank of a letter proposal. The text is escaped for the HTML copy. */
export function fillBlank(proposal: AutopilotProposal, blank: string, answer: string): AutopilotProposal {
	const html = proposal.html;
	if (!html) return proposal;
	const filled = html.replace(escapeHtml(blank), () => escapeHtml(answer.trim()));
	return { ...proposal, html: filled, body: letterText(filled) };
}

/** Any [bracketed blank] still in a letter: it cannot be accepted until the person fills it. */
export const hasBlank = (proposal: AutopilotProposal) => /\[[^\]]{8,}\]/.test(proposal.body);

export const NO_AI_NOTE =
	"No AI provider is set up, so these drafts were written from your saved facts and resume without a model.";
export const AI_LIMIT_NOTE =
	"The AI allowance or spending cap was reached, so these drafts were written from your saved facts and resume without a model.";
export const AI_FAILED_NOTE =
	"The AI provider did not answer, so these drafts were written from your saved facts and resume without a model.";
export const AI_NOTE =
	"A cover letter was drafted by your AI provider. It is a draft: check every sentence before accepting. Resume edits wait for you in a tailored copy.";
