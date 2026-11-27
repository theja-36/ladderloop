/**
 * The lines of a job posting that ask something of the applicant. Rules only, English headings and phrasing; a posting
 * laid out otherwise yields fewer lines, never invented ones. Posting text is data and is only ever quoted back.
 */
export const MAX_REQUIREMENTS = 20;

const HEADING = /^(?:#+\s*)?[^.!?]{2,60}:?$/;
const ASKS =
	/\b(?:require[ds]?|requirements?|qualifications?|must|need(?:ed|s)?|what you(?:'|’| a| wi)?l?l? ?(?:bring|need|do)|about you|looking for|responsibilit|your profile|who you are|nice[- ]to[- ]haves?)\b/i;
const OFFERS =
	/\b(?:we offer|benefits|perks|compensation|salary|about (?:us|the company)|why (?:join|work)|how to apply)\b/i;
const SOUNDS_REQUIRED =
	/\b(?:experience|knowledge|degree|proficien\w+|skills?|ability|familiar\w*|understanding|fluent|must|required|you (?:have|can|will))\b/i;
const BULLET = /^\s*(?:[•▪◦‣·*-]|\d{1,2}[.)])\s+/;
const clean = (line: string) => line.replace(BULLET, "").replaceAll(/\s+/g, " ").trim();

/**
 * The posting's lines that ask for something: bullets under a heading about the work or the person; failing that, any
 * bullet or sentence that reads like a demand.
 */
export function postingRequirements(posting: string): string[] {
	const underHeading: string[] = [];
	const elsewhere: string[] = [];
	let section: "asks" | "offers" | "other" = "other";
	for (const raw of posting.split(/\r?\n/)) {
		const line = clean(raw);
		if (!line) continue;
		const bulleted = BULLET.test(raw);
		if (!bulleted && HEADING.test(line) && line.split(" ").length <= 7) {
			section = OFFERS.test(line) ? "offers" : ASKS.test(line) ? "asks" : "other";
			continue;
		}
		if (section === "offers" || line.length < 8) continue;
		if (section === "asks") underHeading.push(line);
		else if (bulleted && SOUNDS_REQUIRED.test(line)) elsewhere.push(line);
		else if (!bulleted)
			for (const sentence of line.split(/(?<=[.!?])\s+/)) if (SOUNDS_REQUIRED.test(sentence)) elsewhere.push(sentence);
	}
	const chosen = underHeading.length ? underHeading : elsewhere;
	return [...new Set(chosen.map((line) => line.slice(0, 300)))].slice(0, MAX_REQUIREMENTS);
}
