/**
 * Reads a pasted message for a likely change in an application's status. Plain English word rules, no model, no
 * network. When it cannot tell, it says nothing: a missed update costs a manual click, a wrong one misleads.
 */
export type SuggestedStatus = "applied" | "screening" | "interview" | "offer" | "closed";

export type ReadMessage = { subject: string | null; senderDomain: string | null; body: string };

const MAX_EVIDENCE = 200;

const clip = (text: string, max = MAX_EVIDENCE) => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);

/** Splits a paste into the sender's domain, the subject and the sender's own words (quoted replies dropped). */
export function readMessage(pasted: string): ReadMessage {
	let subject: string | null = null;
	let senderDomain: string | null = null;
	const body: string[] = [];
	for (const line of pasted.replaceAll("\r", "").split("\n")) {
		// Everything below a quoted-reply marker was written earlier, often by the person themselves.
		if (/^\s*(?:on .{4,200} wrote:|-{3,}\s*(?:original|forwarded) message\s*-{3,})\s*$/i.test(line)) {
			if (body.some((entry) => entry.trim())) break;
			continue;
		}
		if (/^\s*>/.test(line)) continue;
		const header = /^\s*(from|to|cc|bcc|date|sent|reply-to|subject)\s*:\s*(.*)$/i.exec(line);
		if (header) {
			const name = header[1]?.toLowerCase();
			const value = header[2]?.trim() ?? "";
			if (name === "subject" && subject === null) subject = clip(value) || null;
			// Only the domain is kept; the sender's name and mailbox are dropped here.
			if (name === "from" && senderDomain === null)
				senderDomain = /@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i.exec(value)?.[1]?.toLowerCase().slice(0, 120) ?? null;
			continue;
		}
		body.push(line);
	}
	return { subject, senderDomain, body: body.join("\n").trim() };
}

// Job alerts and newsletters use the same words as real updates, so the whole message is left alone.
const BULK =
	/\b(?:job alert|jobs? (?:you may|you might) (?:like|be interested)|recommended jobs|new jobs (?:for you|matching|that match)|top job picks|your weekly (?:job )?digest|manage your (?:job )?alerts)\b/i;

// A sentence about what might happen is not news about what has.
const CONDITIONAL =
	/\b(?:if (?:you|your|we|selected|shortlisted|successful|there)|should (?:you|your|we)|(?:you|we) (?:may|might|could) |(?:may|might) be (?:invited|contacted|asked)|only (?:shortlisted|successful|selected) (?:candidates|applicants)|(?:candidates|applicants) who|those who|in the event|whether (?:you|your)|before (?:we|you) (?:can )?|once (?:we|you|your))\b/i;

const RULES: [SuggestedStatus, RegExp][] = [
	[
		"closed",
		/\b(?:(?:will not|won't|are not going to|have decided not to|decided not to) (?:be )?(?:mov(?:e|ing) (?:you |your application )?forward|proceed(?:ing)?|progress(?:ing)?|tak(?:e|ing) your application)|not (?:be )?(?:moving|proceeding|progressing) (?:you |your application )?(?:forward|further|ahead)|(?:move|moving|proceed|proceeding) (?:forward )?with (?:other|another) (?:candidates?|applicants?)|(?:pursue|pursuing) (?:other|another) (?:candidates?|applicants?)|your application (?:has been|was) (?:unsuccessful|not successful|declined|rejected)|(?:you have|you've|you were) not (?:been )?(?:selected|shortlisted|successful)|(?:regret|sorry) to (?:inform|tell|let you know)[^.]{0,80}\b(?:not|unsuccessful)|(?:position|role|vacancy) has (?:now )?been (?:filled|closed|cancelled)|(?:unable|not able) to (?:offer you|take your application))\b/i,
	],
	[
		"offer",
		/\b(?:(?:pleased|delighted|happy|excited|thrilled) to (?:offer you(?! (?:the|an|a) (?:opportunity|chance|interview))|extend (?:you )?(?:an?|this|our) (?:formal )?(?:job )?offer)|(?:would|'d) like to (?:formally )?(?:offer you the (?:position|role|job|internship)|extend (?:you )?an offer)|(?:your )?offer (?:letter )?(?:of employment )?is (?:attached|enclosed)|(?:attached|enclosed) is your offer)\b/i,
	],
	[
		"interview",
		/\b(?:invit(?:e|ing) you (?:to|for) (?:an? |the |your )?(?:[a-z-]+ ){0,3}interview|(?:would|'d) like to (?:schedule|arrange|set up|book|invite you (?:to|for)) (?:an? |the |your )?(?:[a-z-]+ ){0,3}interview|your (?:[a-z-]+ ){0,2}interview (?:is|has been) (?:now )?(?:scheduled|confirmed|booked)|(?:select|choose|pick|book) (?:a )?(?:time|slot) for your (?:[a-z-]+ ){0,2}interview|(?:moving|move|advance|advancing) you (?:forward )?to (?:the |an? )?(?:[a-z-]+ ){0,2}interview)\b/i,
	],
	[
		"screening",
		/\b(?:invit(?:e|ing) you (?:to )?(?:complete|take) (?:an? |the |our |this )?(?:[a-z-]+ ){0,3}(?:assessment|test|challenge|screening)|please (?:complete|take) (?:the|this|our|your|an?) (?:[a-z-]+ ){0,3}(?:assessment|test|challenge)|(?:schedule|arrange|set up|book) (?:an? )?(?:[a-z-]+ ){0,2}(?:phone|screening|intro|introductory|recruiter) (?:call|screen|chat))\b/i,
	],
	[
		"applied",
		/\b(?:(?:we have|we've) (?:now )?received your application|thank you for (?:applying|your application)|your application (?:has been|was) (?:successfully )?(?:received|submitted)|application (?:received|submitted) successfully)\b/i,
	],
];

const sentences = (text: string) =>
	text
		// Unwrap hard line breaks inside a paragraph, then split on sentence ends and blank lines.
		.split(/\n\s*\n/)
		.flatMap((paragraph) => paragraph.replaceAll(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/))
		.map((sentence) => sentence.trim())
		.filter(Boolean);

export type Classification = { status: SuggestedStatus; evidence: string };

/**
 * The strongest statement wins: a rejection that begins "thank you for applying" is a rejection. Null when nothing
 * says clearly that the application moved.
 */
export function classifyMessage(message: ReadMessage): Classification | null {
	const whole = `${message.subject ?? ""}\n${message.body}`;
	if (BULK.test(whole)) return null;
	const candidates = [...(message.subject ? [message.subject] : []), ...sentences(message.body)].map((original) => ({
		original,
		plain: original.replaceAll(/[‘’]/g, "'"),
	}));
	for (const [status, pattern] of RULES)
		for (const { original, plain } of candidates)
			if (pattern.test(plain) && !CONDITIONAL.test(plain)) return { status, evidence: clip(original) };
	return null;
}
