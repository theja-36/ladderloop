/**
 * Keywords for a LinkedIn profile, read from the person's own saved job postings and target roles. Rules only: a term
 * is suggested when it shows up in more than one posting (or in the one posting there is), never because a model
 * thought it sounded good. Posting text is untrusted data; it is only counted and quoted back, never obeyed.
 */

export type ListingKeyword = {
	term: string;
	/** How many of the person's postings mention it. */
	postings: number;
};

const STOP = new Set(
	`a about above across after again all also an and any are as at be because been before being below between both but by can could
	did do does doing down during each either else etc few for from further had has have having he her here hers him his how i if in
	into is it its itself just may me more most my no nor not now of off on once only or other our ours out over own per same she
	should so some such than that the their theirs them then there these they this those through to too under until up us very was
	we were what when where which while who whom why will with within without would you your yours
	able across apply applicant applicants application band benefits candidate candidates career careers company role roles
	team teams job jobs work working worked works year years month months week weeks day days time full part full-time part-time
	experience experiences required requirements requirement preferred plus including include includes ensure strong good great
	excellent ability abilities skills skill knowledge looking join joining opportunity opportunities responsibilities
	responsibility qualifications qualification bonus salary paid equal employer employment position positions location remote
	hybrid onsite office offer offers need needs like new best well high highly help helps using use used based within across
	environment environments passion passionate motivated driven fast growing growth world leading leader leaders etc
	senior junior lead principal staff intern internship graduate entry level hiring hire hires
	monday friday please contact send email resume cv cover letter submit deadline closing date`
		.split(/\s+/)
		.filter(Boolean),
);

/** Words that start or end a phrase that says nothing on its own. */
const WEAK_EDGE = new Set(["of", "in", "to", "and", "or", "for", "with", "on", "at", "the", "a", "an", "as", "by"]);

const TOKEN = /[\p{L}\p{N}][\p{L}\p{N}+#./'’-]*/gu;

const clean = (word: string) => word.replace(/^[./'’-]+|[./'’-]+$/g, "");

function wordsOf(text: string): string[] {
	return (text.match(TOKEN) ?? []).map(clean).filter(Boolean);
}

const isTermWord = (word: string) => {
	const lower = word.toLowerCase();
	if (STOP.has(lower)) return false;
	if (/^\d+$/.test(lower)) return false;
	// One or two letters is noise, except a known single-letter language or a symbol-bearing term (C++, C#, R).
	if (lower.length < 3 && !/^(?:c|r|go|ai|ml|qa|ux|ui|bi|hr|pm|js|ts|bd|c\+\+|c#)$/i.test(lower)) return false;
	return true;
};

/** Distinct candidate terms (one and two words, lower case) in one posting. */
function termsIn(text: string): Map<string, { shown: string; weight: number }> {
	const found = new Map<string, { shown: string; weight: number }>();
	const words = wordsOf(text);
	const note = (shown: string, weight: number) => {
		const key = shown.toLowerCase();
		const known = found.get(key);
		if (!known || weight > known.weight) found.set(key, { shown, weight });
	};
	for (let index = 0; index < words.length; index++) {
		const word = words[index];
		if (!word) continue;
		// A name that carries its own capitals or symbols (Kubernetes, PostgreSQL, C#, Node.js) reads as a tool or skill.
		const tool =
			/[A-Z].*[A-Z]|[+#.]|^[A-Z][a-z]+\d*$/.test(word) && index > 0 && !/^[A-Z][a-z]+$/.test(words[index - 1] ?? "");
		if (isTermWord(word)) note(word, tool ? 2 : 1);
		const next = words[index + 1];
		if (next && isTermWord(word) && isTermWord(next) && !WEAK_EDGE.has(next.toLowerCase())) note(`${word} ${next}`, 1);
	}
	return found;
}

/**
 * The terms several of the person's postings share, most shared first. With one posting there is nothing to share, so
 * a term needs to be a tool-like word to be offered. Role words of the person's own target roles come first because
 * they asked for them.
 */
export function listingKeywords(postings: readonly string[], limit = 20): ListingKeyword[] {
	const texts = postings.map((text) => text.slice(0, 20_000)).filter((text) => text.trim().length > 0);
	if (texts.length === 0) return [];
	const counts = new Map<string, { shown: string; postings: number; weight: number }>();
	for (const text of texts)
		for (const [key, { shown, weight }] of termsIn(text)) {
			const known = counts.get(key);
			if (known) {
				known.postings += 1;
				known.weight = Math.max(known.weight, weight);
			} else counts.set(key, { shown, postings: 1, weight });
		}
	const needed = texts.length === 1 ? 1 : 2;
	return [...counts.values()]
		.filter((entry) => entry.postings >= needed && (texts.length > 1 || entry.weight > 1))
		.sort((a, b) => b.postings - a.postings || b.weight - a.weight || a.shown.localeCompare(b.shown))
		.slice(0, limit)
		.map(({ shown, postings: count }) => ({ term: shown, postings: count }));
}

/** The meaningful words of a role title: "Senior Data Analyst" gives data and analyst. */
export function roleWords(role: string): string[] {
	return [
		...new Set(
			wordsOf(role)
				.filter(isTermWord)
				.map((word) => word.toLowerCase()),
		),
	];
}

/** Whether a text mentions a term, as a whole word or phrase and ignoring case. */
export function mentions(text: string, term: string): boolean {
	const escaped = term.trim().replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
	if (!escaped) return false;
	return new RegExp(String.raw`(?<![\p{L}\p{N}])${escaped}(?![\p{L}\p{N}])`, "iu").test(text);
}
