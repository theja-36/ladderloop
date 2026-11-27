/**
 * Reads a location string a source supplied ("London, UK", "Remote - US"). It only recognises what the string says:
 * a country name or code in its last part, a leading city, and the words remote or hybrid. Anything else stays null.
 */
const COUNTRIES: Record<string, string> = {
	"united states": "US",
	"united states of america": "US",
	usa: "US",
	us: "US",
	"united kingdom": "GB",
	uk: "GB",
	"great britain": "GB",
	england: "GB",
	scotland: "GB",
	wales: "GB",
	india: "IN",
	australia: "AU",
	ireland: "IE",
	germany: "DE",
	deutschland: "DE",
	netherlands: "NL",
	"the netherlands": "NL",
	france: "FR",
	spain: "ES",
	portugal: "PT",
	sweden: "SE",
	denmark: "DK",
	switzerland: "CH",
	belgium: "BE",
	austria: "AT",
	poland: "PL",
	italy: "IT",
	finland: "FI",
	norway: "NO",
	canada: "CA",
};
const CODES = new Set(Object.values(COUNTRIES));

export type ParsedLocation = {
	country: string | null;
	city: string | null;
	arrangement: "remote" | "hybrid" | null;
};

export function countryFromText(value: string): string | null {
	const text = value.trim().toLocaleLowerCase().replaceAll(".", "");
	if (COUNTRIES[text]) return COUNTRIES[text];
	const upper = value.trim().toUpperCase();
	return upper.length === 2 && CODES.has(upper) ? upper : null;
}

export function parseLocation(text: string | null | undefined): ParsedLocation {
	const value = (text ?? "").trim();
	if (!value) return { country: null, city: null, arrangement: null };
	const arrangement = /\bhybrid\b/i.test(value) ? "hybrid" : /\bremote\b/i.test(value) ? "remote" : null;
	const parts = value
		.split(/[,;|/]| - | – /)
		.map((part) =>
			part
				.replaceAll(/\b(remote|hybrid|on-?site)\b/gi, "")
				.replaceAll(/[()]/g, "")
				.trim(),
		)
		.filter(Boolean);
	let country: string | null = null;
	for (let i = parts.length - 1; i >= 0 && country === null; i--) country = countryFromText(parts[i] ?? "");
	const first = parts[0] ?? null;
	const city = first && countryFromText(first) === null ? first : null;
	return { country, city: city && city.length <= 120 ? city : null, arrangement };
}
