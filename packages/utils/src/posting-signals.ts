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
	| "no-location";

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
