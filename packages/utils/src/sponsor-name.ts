/**
 * Organisation-name matching for sponsor registers. The rules are deliberately narrow: a wrong match would tell a
 * person that an employer is licensed when a different organisation is, so a doubtful name is "not found".
 *
 * Three rules, tried in order, and nothing else:
 *  1. `exact`: the names are equal after normalisation (case, accents, punctuation, `&` and "and", and legal-form
 *     words such as Ltd, Limited, PLC, LLP, Inc, LLC, GmbH are removed from the end of the name).
 *  2. `token-set`: both names have the same words in a different order once "the" and "and" are ignored
 *     ("Data Leeds Ltd" and "Leeds Data Limited"). At least two words, and every word must be present on both sides.
 *  3. `compact`: the names are equal once spaces are removed ("Mc Donalds" and "McDonalds"), at least 6 letters.
 *
 * Never matched: a name that only starts with, contains, or is contained in another ("Apple" and "Apple Tree
 * Nursery"), a name with an extra word such as Group, Holdings, UK or Europe, or names that differ by a letter.
 * Adding a rule is a product decision: it needs a near-miss test that shows what it must not match.
 */

const LEGAL_FORMS = new Set([
	"inc",
	"incorporated",
	"ltd",
	"limited",
	"llc",
	"llp",
	"plc",
	"gmbh",
	"ag",
	"bv",
	"sa",
	"pty",
	"co",
	"corp",
	"corporation",
	"company",
]);

/**
 * Lower case, accents and punctuation removed, `&` read as "and", and legal forms dropped from the END of the name only
 * ("Smith & Co Ltd" is "smith"). A legal-form word at the start or in the middle is part of the name: "AG Barr plc" is
 * "ag barr", never "barr", and "Inc Arts Ltd" is "inc arts". The first word is never removed.
 */
export function normalizeOrganisationName(input: string): string {
	const words = input
		.normalize("NFKD")
		.replaceAll(/\p{M}/gu, "")
		.toLowerCase()
		.replaceAll("&", " and ")
		// Dotted forms such as B.V. and S.A. are one word.
		.replaceAll(/\b([a-z])\.([a-z])\b\.?/g, "$1$2")
		.replaceAll(/[^a-z0-9]+/g, " ")
		.trim()
		.split(" ")
		.filter(Boolean);
	const trailing = (word: string | undefined) => word !== undefined && (LEGAL_FORMS.has(word) || word === "and");
	while (words.length > 1 && trailing(words.at(-1))) words.pop();
	return words.join(" ");
}

const IGNORED_WORDS = new Set(["the", "and"]);
export const MIN_TOKEN_SET_WORDS = 2;
export const MIN_COMPACT_LENGTH = 6;

export type SponsorNameKeys = {
	/** The normalised name: the key of an exact match. */
	norm: string;
	/** Words without "the" and "and", sorted, joined by a space; empty when fewer than two words remain. */
	tokenKey: string;
	/** The normalised name with spaces removed; empty when shorter than six characters. */
	compactKey: string;
};

export function sponsorNameKeys(name: string): SponsorNameKeys {
	const norm = normalizeOrganisationName(name);
	const words = norm.split(" ").filter((word) => word && !IGNORED_WORDS.has(word));
	const compact = norm.replaceAll(" ", "");
	return {
		norm,
		tokenKey: words.length >= MIN_TOKEN_SET_WORDS ? words.toSorted().join(" ") : "",
		compactKey: compact.length >= MIN_COMPACT_LENGTH ? compact : "",
	};
}

export type SponsorNameMatch = "exact" | "token-set" | "compact";

/** The strongest rule under which two names are the same organisation, or null. */
export function matchSponsorNames(a: SponsorNameKeys, b: SponsorNameKeys): SponsorNameMatch | null {
	if (a.norm && a.norm === b.norm) return "exact";
	if (a.tokenKey && a.tokenKey === b.tokenKey) return "token-set";
	if (a.compactKey && a.compactKey === b.compactKey) return "compact";
	return null;
}
