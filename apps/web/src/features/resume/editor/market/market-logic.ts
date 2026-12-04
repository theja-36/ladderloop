import type { MarketFinding, MarketFindingSeverity } from "@reactive-resume/resume/market-check";
import type { DetailPrompt } from "@reactive-resume/resume/market-details";
import type { MarketProposal } from "@reactive-resume/resume/market-proposal";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { generateId } from "@reactive-resume/utils/string";

/** Pure helpers for the Market tab (Check → Market). Nothing here reads the store or the network. */

export const MARKET_SEVERITIES: readonly MarketFindingSeverity[] = ["fix", "consider", "info"];

export type SeverityGroup = { severity: MarketFindingSeverity; findings: MarketFinding[] };

/** Findings grouped Fix, Consider, Info (empty groups are left out), in the engine's own order inside each. */
export function groupBySeverity(findings: readonly MarketFinding[]): SeverityGroup[] {
	return MARKET_SEVERITIES.map((severity) => ({
		severity,
		findings: findings.filter((finding) => finding.severity === severity),
	})).filter((group) => group.findings.length > 0);
}

/**
 * The finding codes about the page itself: paper, dates and length. They drive the "Fits {country}" chip; wording,
 * personal details and section advice don't, so the chip never claims more than it checked.
 */
const FIT_CODES = new Set<MarketFinding["code"]>([
	"page-format",
	"date-format",
	"date-format-mixed",
	"too-many-pages",
	"over-word-budget",
]);

export type FitStatus = { kind: "fits" } | { kind: "differs"; count: number };

/** Whether the page, paper and date checks pass for the countries; "differs" counts the findings behind it. */
export function fitStatus(findings: readonly MarketFinding[], countries: readonly string[]): FitStatus {
	const count = findings.filter(
		(finding) => FIT_CODES.has(finding.code) && finding.markets.some((market) => countries.includes(market)),
	).length;
	return count === 0 ? { kind: "fits" } : { kind: "differs", count };
}

/** The exact text a proposal takes off the resume, or null when it removes nothing. */
export function whatGoes(proposal: MarketProposal): string | null {
	return proposal.kind === "custom-field-removal" ? proposal.text : null;
}

/** The findings a finding disagrees with, so the panel can name which countries pull in different directions. */
export function conflictingFindings(finding: MarketFinding, all: readonly MarketFinding[]): MarketFinding[] {
	const ids = new Set(finding.conflictsWith ?? []);
	return all.filter((other) => ids.has(other.id));
}

/** A question the person can answer right here: the one place their own words land. Otherwise Write is the place. */
export type AnswerTarget =
	| { kind: "phone"; label: string }
	| { kind: "location"; label: string }
	| { kind: "write"; section: string };

export function answerTargetOf(finding: MarketFinding): AnswerTarget | null {
	if (!finding.question) return null;
	if (finding.code === "contact-phone") return { kind: "phone", label: "Phone number" };
	if (finding.code === "contact-city") return { kind: "location", label: "City" };
	if (finding.section && finding.section !== "basics") return { kind: "write", section: finding.section };
	return null;
}

/** The edit that puts the person's own typed words on their resume, or null when the answer is blank. */
export function answerEdit(target: AnswerTarget, answer: string): ((draft: ResumeData) => void) | null {
	const text = answer.trim();
	if (!text) return null;
	if (target.kind === "phone")
		return (draft) => {
			draft.basics.phone = text;
		};
	if (target.kind === "location")
		return (draft) => {
			draft.basics.location = text;
		};
	return null;
}

/** Where a detail the person writes can go: one line on the contact line, or Write for the rest. */
export type DetailDestination = { kind: "contact-line" } | { kind: "write"; section: string };

export function detailDestination(prompt: DetailPrompt): DetailDestination {
	switch (prompt.topic) {
		case "relocation":
		case "work-authorization":
		case "availability":
			return { kind: "contact-line" };
		case "languages":
			return { kind: "write", section: "languages" };
		case "phone-country-code":
			return { kind: "write", section: "basics" };
		case "extra":
			return { kind: "write", section: "summary" };
	}
}

/** Adds the person's own words as one line on the contact line. Never anything they did not type. */
export function addContactLine(text: string): ((draft: ResumeData) => void) | null {
	const value = text.trim();
	if (!value) return null;
	return (draft) => {
		draft.basics.customFields.push({ id: generateId(), icon: "", text: value, link: "" });
	};
}

/** Selecting up to three countries: add and remove keep the order the person chose. */
export function nextMarkets(
	current: readonly string[],
	action: { add: string } | { remove: string },
	max = 3,
): string[] {
	if ("remove" in action) return current.filter((code) => code !== action.remove);
	if (current.includes(action.add) || current.length >= max) return [...current];
	return [...current, action.add];
}
