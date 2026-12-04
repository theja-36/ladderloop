/**
 * Reasons to look at a posting more closely, each from something the posting or our own record of it shows. None of
 * them says a job is fake, filled or a scam, and finding none says nothing about whether it is real.
 */
export type PostingSignalCode =
	| "closed"
	| "deadline-passed"
	| "asks-payment"
	| "chat-app-contact"
	| "unclear-employer"
	| "reposted"
	| "not-rechecked"
	| "old"
	| "also-listed"
	| "thin"
	| "no-pay"
	| "no-location"
	| "free-mail-contact"
	| "asks-for-id-or-bank"
	| "buy-equipment"
	| "guaranteed-income"
	| "no-interview-hire";

export type PostingSignal = {
	code: PostingSignalCode;
	/** "check" is worth acting on before applying; "note" is a gap in what the posting says. */
	level: "check" | "note";
	/** The posting's own words, when the signal comes from them. */
	quote?: string;
	days?: number;
	count?: number;
};

export type PostingFacts = {
	company: string;
	description: string;
	/** Left out when nobody recorded it: an unknown date is not a signal. */
	postedAt?: string | null;
	deadline?: string | null;
	hasPay: boolean;
	hasLocation: boolean;
	lastCheckedAt?: string | null;
	closed?: boolean;
	/** Closed listings of the same employer, title and place seen before this one. */
	earlierClosed?: number;
	alsoListed?: number;
};

/** Product choices, not a standard: shown with the signal so a person can weigh them. */
export const OLD_AFTER_DAYS = 45;
export const RECHECK_AFTER_DAYS = 14;
export const THIN_UNDER_WORDS = 80;

const NEGATED = /\b(?:no|never|not|without|nor|don't|do not|won't|will not)\b/i;
const PAYMENT =
	/\b(?:(?:registration|application|processing|training|placement|joining|security)\s+(?:fee|deposit|charges?)|pay(?:ing)?\s+(?:us\s+)?(?:a|an|the)\s+(?:refundable\s+)?(?:fee|deposit))\b/i;
const CHAT_APP =
	/\b(?:contact|message|reach|apply|text|dm|ping|send)\b[^.\n]{0,60}\b(?:whats ?app|telegram)\b|\b(?:whats ?app|telegram)\b[^.\n]{0,30}\b(?:only|to apply|number)\b/i;
const FREE_MAIL =
	/\b(?:contact|email|e-mail|send|apply|resume|cv|reach)\b[^.\n]{0,80}[\w.+-]+@(?:gmail|yahoo|outlook|hotmail|aol|proton(?:mail)?|icloud|rediffmail)\.[a-z.]+/i;
const ID_OR_BANK =
	/\b(?:send|share|provide|submit|upload)\b[^.\n]{0,60}\b(?:passport|ssn|social security|national insurance|aadhaar|bank (?:account|details|login)|card number|id card|driving licen[cs]e)\b/i;
const BUY_EQUIPMENT =
	/\b(?:buy|purchase|order)\b[^.\n]{0,50}\b(?:your own )?(?:equipment|laptop|software|starter kit|gift cards?)\b[^.\n]{0,40}\b(?:reimburs|refund|company will|we will)|\b(?:cheque|check)\b[^.\n]{0,40}\b(?:deposit|cash)\b/i;
const GUARANTEED =
	/\b(?:guaranteed (?:job|income|salary|placement)|earn\s+[$£€₹]?\s?\d[\d,]*\s*(?:\/|per|a)\s*(?:day|week)|no experience (?:needed|required)[^.\n]{0,40}[$£€₹]\s?\d)/i;
const NO_INTERVIEW =
	/\b(?:hired|hiring|selected|offer)\b[^.\n]{0,40}\b(?:immediately|instantly|on the spot)\b[^.\n]{0,40}\b(?:without|no)\b[^.\n]{0,20}\binterview|\bno interview\b/i;
const UNNAMED_COMPANY = /^(?:|confidential|undisclosed|private|company|employer|stealth|n\/?a|-)$/i;
const UNNAMED_IN_TEXT =
	/\b(?:our client|confidential (?:company|employer|client)|a (?:leading|well[- ]known|reputed) (?:company|client|organi[sz]ation))\b/i;

const sentences = (text: string) =>
	text
		.replaceAll("’", "'")
		.split(/(?<=[.!?])\s+|\n+/)
		.map((entry) => entry.replaceAll(/\s+/g, " ").trim())
		.filter(Boolean);

const quoted = (list: string[], pattern: RegExp) => list.find((entry) => pattern.test(entry))?.slice(0, 200);

const daysSince = (iso: string, now: Date) => Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);

export function postingSignals(facts: PostingFacts, now: Date): PostingSignal[] {
	const signals: PostingSignal[] = [];
	const lines = sentences(facts.description);
	if (facts.closed) signals.push({ code: "closed", level: "check" });
	if (facts.deadline && facts.deadline < now.toISOString().slice(0, 10))
		signals.push({ code: "deadline-passed", level: "check" });

	const payment = lines.find((line) => {
		const match = PAYMENT.exec(line);
		return match !== null && !NEGATED.test(line.slice(0, match.index));
	});
	if (payment) signals.push({ code: "asks-payment", level: "check", quote: payment.slice(0, 200) });
	const chat = quoted(lines, CHAT_APP);
	if (chat) signals.push({ code: "chat-app-contact", level: "check", quote: chat });

	const freeMail = quoted(lines, FREE_MAIL);
	if (freeMail) signals.push({ code: "free-mail-contact", level: "check", quote: freeMail });
	const idBank = quoted(lines, ID_OR_BANK);
	if (idBank) signals.push({ code: "asks-for-id-or-bank", level: "check", quote: idBank });
	const equipment = quoted(lines, BUY_EQUIPMENT);
	if (equipment) signals.push({ code: "buy-equipment", level: "check", quote: equipment });
	const guaranteed = quoted(lines, GUARANTEED);
	if (guaranteed) signals.push({ code: "guaranteed-income", level: "check", quote: guaranteed });
	const noInterview = quoted(lines, NO_INTERVIEW);
	if (noInterview) signals.push({ code: "no-interview-hire", level: "check", quote: noInterview });

	const unnamed = quoted(lines, UNNAMED_IN_TEXT);
	if (UNNAMED_COMPANY.test(facts.company.trim())) signals.push({ code: "unclear-employer", level: "check" });
	else if (unnamed) signals.push({ code: "unclear-employer", level: "check", quote: unnamed });

	if (facts.earlierClosed) signals.push({ code: "reposted", level: "check", count: facts.earlierClosed });
	if (facts.lastCheckedAt && !facts.closed) {
		const days = daysSince(facts.lastCheckedAt, now);
		if (days > RECHECK_AFTER_DAYS) signals.push({ code: "not-rechecked", level: "check", days });
	}
	if (facts.postedAt) {
		const days = daysSince(facts.postedAt, now);
		if (days > OLD_AFTER_DAYS) signals.push({ code: "old", level: "check", days });
	}
	if (facts.alsoListed) signals.push({ code: "also-listed", level: "note", count: facts.alsoListed });

	const words = facts.description.split(/\s+/).filter(Boolean).length;
	if (words < THIN_UNDER_WORDS) signals.push({ code: "thin", level: "note", count: words });
	if (!facts.hasPay) signals.push({ code: "no-pay", level: "note" });
	if (!facts.hasLocation) signals.push({ code: "no-location", level: "note" });
	return signals;
}

/** Signs that a posting may be a scam. Staleness (closed, old, passed deadline) says a job is gone, not that it is fake. */
const STRONG: ReadonlySet<PostingSignalCode> = new Set<PostingSignalCode>([
	"asks-payment",
	"asks-for-id-or-bank",
	"buy-equipment",
	"guaranteed-income",
	"no-interview-hire",
]);
const SOFT_SCAM: ReadonlySet<PostingSignalCode> = new Set<PostingSignalCode>([
	"chat-app-contact",
	"unclear-employer",
	"free-mail-contact",
	"reposted",
]);

export type PostingVerdict = "looks-genuine" | "check-first" | "strong-scam-signs";

/**
 * One label for a list row. Never a guarantee either way: "looks genuine" only means none of these signs were found.
 * Strong scam signs: any money, identity, equipment, guaranteed-income or no-interview request, or two softer signs
 * together (chat-app contact, unnamed employer, free-mail address, repost).
 */
export function postingVerdict(signals: readonly PostingSignal[]): PostingVerdict {
	if (signals.some((signal) => STRONG.has(signal.code))) return "strong-scam-signs";
	if (signals.filter((signal) => SOFT_SCAM.has(signal.code)).length >= 2) return "strong-scam-signs";
	return signals.some((signal) => signal.level === "check") ? "check-first" : "looks-genuine";
}
