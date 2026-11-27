/** The same shape as `SponsorshipEvidence` in the listings schema, for text from any posting. */
export type SponsorshipLine = { state: "offers" | "denies"; quote: string; field: "posting-text" | "source-field" };

/**
 * What a posting's own words say about visa sponsorship. Deliberately narrow: only a handful of clear phrasings count,
 * each is returned with the sentence it came from, and everything else (including silence) stays unknown. Both
 * "offers" and "denies" can be returned for one posting when it says both, so ambiguity is shown rather than resolved.
 * This is evidence from text, not an immigration determination (docs/decisions.md D-034).
 */
const OFFERS: RegExp[] = [
	/\bvisa sponsorship (?:is |may be |will be )?(?:available|provided|offered|supported)\b/i,
	/\b(?:we|company|employer)(?: can| will| do| does)? (?:offer|provide|support|sponsor)s?(?: you with)? (?:a )?(?:work )?visa(?: sponsorship)?\b/i,
	/\b(?:we|company) (?:can|will|are able to|do) sponsor\b/i,
	/\bsponsorship (?:is )?(?:available|offered|provided)\b/i,
	/\brelocation and visa support\b/i,
];

const DENIES: RegExp[] = [
	/\b(?:no|without) (?:visa |work visa |employment )?sponsorship\b/i,
	/\b(?:unable|not able|cannot|can't|can not|won't|will not) (?:to )?(?:offer |provide )?(?:visa |work visa )?sponsor/i,
	/\b(?:do|does) not (?:offer|provide|support|sponsor) (?:work )?(?:visa )?(?:sponsorship)?\b/i,
	/\b(?:not|aren't|isn't) (?:currently )?(?:offering|providing|able to offer|able to provide) (?:work )?(?:visa )?sponsorship\b/i,
	/\bsponsorship (?:is )?(?:not|n't) (?:available|offered|provided)\b/i,
	/\bmust (?:already )?(?:have|hold) (?:the )?(?:right|authori[sz]ation) to work\b/i,
];

function sentences(text: string): string[] {
	return text
		.replaceAll(/\s+/g, " ")
		.split(/(?<=[.!?])\s+|\n+| - /)
		.map((entry) => entry.trim())
		.filter(Boolean);
}

export function detectSponsorshipEvidence(text: string): SponsorshipLine[] {
	const found: SponsorshipLine[] = [];
	for (const sentence of sentences(text)) {
		const quote = sentence.slice(0, 300);
		// Postings often use typographic apostrophes; "can’t" must read like "can't". The quote keeps the original.
		const plain = sentence.replaceAll("’", "'");
		// A denial wins inside one sentence ("we cannot offer visa sponsorship" also matches an offer pattern).
		if (DENIES.some((pattern) => pattern.test(plain))) {
			if (!found.some((entry) => entry.state === "denies" && entry.quote === quote))
				found.push({ state: "denies", quote, field: "posting-text" });
		} else if (OFFERS.some((pattern) => pattern.test(plain))) {
			if (!found.some((entry) => entry.state === "offers" && entry.quote === quote))
				found.push({ state: "offers", quote, field: "posting-text" });
		}
		if (found.length >= 5) break;
	}
	return found;
}

/** What a posting's words say overall, for filtering. Saying nothing is its own answer, never a "no". */
export function sponsorshipWording(text: string | null | undefined): "offers" | "denies" | "both" | "silent" {
	const found = detectSponsorshipEvidence(text ?? "");
	const offers = found.some((entry) => entry.state === "offers");
	const denies = found.some((entry) => entry.state === "denies");
	return offers && denies ? "both" : offers ? "offers" : denies ? "denies" : "silent";
}
