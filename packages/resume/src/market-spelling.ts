/**
 * A deliberately small, conservative list of British and American spelling pairs. It only touches running text
 * (summary and bullet passages), never names: a capitalized word in mid-sentence is left alone ("Labour Party",
 * "Color Labs"), as are words inside tags, links and e-mail addresses. Words that are the same in both variants, or that
 * differ by meaning ("program", "license", "practice"), are not listed.
 */
export type SpellingVariant = "us" | "uk";

const PAIRS: [uk: string, us: string][] = [];
const ONE_WAY_UK_TO_US: [string, string][] = [["programme", "program"]];

// -ise / -ize families: stem, with the endings both spellings take.
const IZE_STEMS = [
	"organ",
	"real",
	"recogn",
	"special",
	"optim",
	"priorit",
	"summar",
	"minim",
	"maxim",
	"util",
	"standard",
	"custom",
	"categor",
	"emphas",
	"final",
	"central",
	"character",
	"digit",
	"local",
	"mobil",
	"modern",
	"personal",
	"general",
	"visual",
	"synchron",
	"harmon",
	"capital",
	"author",
	"apolog",
	"memor",
	"normal",
	"rational",
	"stabil",
	"commercial",
	"familiar",
];
for (const stem of IZE_STEMS)
	for (const ending of ["e", "es", "ed", "ing", "ation", "ations", "ational"])
		PAIRS.push([`${stem}is${ending}`, `${stem}iz${ending}`]);

// -our / -or
for (const stem of ["col", "fav", "hon", "behavi", "lab", "neighb", "harb", "hum", "rum", "flav", "endeav"])
	for (const ending of ["our", "ours", "oured", "ouring", "ourite", "ourful"])
		PAIRS.push([`${stem}${ending}`, `${stem}${ending.replace("ou", "o")}`]);

// -re / -er, -ce / -se
for (const [uk, us] of <[string, string][]>[
	["centre", "center"],
	["centres", "centers"],
	["centred", "centered"],
	["metre", "meter"],
	["metres", "meters"],
	["litre", "liter"],
	["theatre", "theater"],
	["fibre", "fiber"],
	["calibre", "caliber"],
	["defence", "defense"],
	["offence", "offense"],
	["catalogue", "catalog"],
	["catalogues", "catalogs"],
	["analyse", "analyze"],
	["analysed", "analyzed"],
	["analysing", "analyzing"],
	["travelled", "traveled"],
	["travelling", "traveling"],
	["traveller", "traveler"],
	["labelled", "labeled"],
	["labelling", "labeling"],
	["modelled", "modeled"],
	["modelling", "modeling"],
	["cancelled", "canceled"],
	["cancelling", "canceling"],
	["channelled", "channeled"],
	["counselling", "counseling"],
	["counsellor", "counselor"],
	["fuelled", "fueled"],
	["levelled", "leveled"],
	["signalled", "signaled"],
	["enrol", "enroll"],
	["enrolment", "enrollment"],
	["fulfil", "fulfill"],
	["fulfilment", "fulfillment"],
	["skilful", "skillful"],
	["grey", "gray"],
	["aluminium", "aluminum"],
	["artefact", "artifact"],
	["artefacts", "artifacts"],
	["sceptical", "skeptical"],
	["ageing", "aging"],
	["cosy", "cozy"],
	["tyre", "tire"],
	["tyres", "tires"],
	["mould", "mold"],
	["plough", "plow"],
]) {
	PAIRS.push([uk, us]);
}

const UK_TO_US = new Map<string, string>([...PAIRS, ...ONE_WAY_UK_TO_US]);
// "program" is also the computing word in UK English, so the reverse of programme is never offered.
const US_TO_UK = new Map<string, string>(PAIRS.map(([uk, us]) => [us, uk]));

const mapFor = (from: SpellingVariant) => (from === "uk" ? UK_TO_US : US_TO_UK);

const TAG = /(<[^>]*>)/;
const WORD = /\p{L}+/gu;

function recase(original: string, replacement: string): string {
	if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
	if (original[0] === original[0]?.toUpperCase() && original[0] !== original[0]?.toLowerCase())
		return replacement.charAt(0).toUpperCase() + replacement.slice(1);
	return replacement;
}

type Change = { from: string; to: string; word: string };

/**
 * Walks the text of some HTML and calls `visit` for each listed word of the `from` variant that is safe to change.
 * Returns the HTML with those words rewritten to the other variant (unchanged when nothing matched).
 */
function walk(html: string, from: SpellingVariant, changes?: Change[]): string {
	const map = mapFor(from);
	let before = "";
	return html
		.split(TAG)
		.map((part, index) => {
			if (index % 2 === 1) return part;
			const rewritten = part.replace(WORD, (word, offset: number) => {
				const lower = word.toLowerCase();
				const replacement = map.get(lower);
				const seen = before + part.slice(0, offset);
				const previous = seen.at(-1) ?? "";
				// Names stay as written: a capitalized word that doesn't start a sentence. Links and addresses too.
				const startsSentence = seen.trim() === "" || /[.!?]\s*$/.test(seen);
				const capitalized = word[0] !== word[0]?.toLowerCase() && word !== word.toUpperCase();
				const next = part.charAt(offset + word.length);
				const inAddress = /[@/.\\]/.test(previous) || /[@/]/.test(next);
				if (!replacement || inAddress || (capitalized && !startsSentence)) return word;
				const to = recase(word, replacement);
				changes?.push({ from: word, to, word: lower });
				return to;
			});
			before += part;
			return rewritten;
		})
		.join("");
}

/** The listed words of one variant in some HTML that can be changed to the other, in order. */
export function findSpelling(html: string, variant: SpellingVariant): { from: string; to: string }[] {
	const changes: Change[] = [];
	walk(html, variant, changes);
	return changes.map(({ from, to }) => ({ from, to }));
}

/** The HTML with the listed words of `from` rewritten to the other variant. Everything else is byte for byte. */
export const respell = (html: string, from: SpellingVariant): string => walk(html, from);
