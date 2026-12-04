import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { asArray, asHttpUrl, asIso, asNumber, asRecord, asString, looksLikeInternship } from "./types";

/**
 * Le Forem (Wallonia, Belgium) job offers, through the Opendatasoft dataset `offres-d-emploi-forem` on odwb.be
 * (dataset metadata read 2026-12-04; licence CC BY-SA 4.0, publisher Le Forem, timezone Europe/Brussels).
 * Attribution to show: "Source: Le Forem (CC BY-SA 4.0)". `GET .../records` with no key returns
 * `{ total_count, results }`, at most 100 per page.
 *
 * Field names and types come from the metadata. The records endpoint itself was rate limited (HTTP 429) on
 * 2026-12-04, so these are UNVERIFIED against a live record: the values of `typecontrat` and `regimetravail`, the host
 * of `url`, and whether `;`-multivalued fields arrive as arrays or as strings (both are read). The dataset has no job
 * text and no pay, so `description` is empty and `salary` null.
 *
 * A "board" is `latest` (newest offers first) or a keyword such as `data-analyst`, searched in the offer title.
 */
const PAGE_SIZE = 100;
const BOARD = /^[a-z0-9][a-z0-9-]{0,50}$/;
const RECORDS = "https://www.odwb.be/api/explore/v2.1/catalog/datasets/offres-d-emploi-forem/records";

/** A multivalued field: an array, or one string with `;` between values. */
function values(value: unknown, max = 120): string[] {
	const parts = Array.isArray(value) ? value : typeof value === "string" ? value.split(";") : [];
	return parts.flatMap((part) => asString(part, max) ?? []);
}

/** Only an offer page on leforem.be over https. */
function foremUrl(value: unknown): string | null {
	const url = asHttpUrl(value);
	if (!url) return null;
	const { protocol, hostname } = new URL(url);
	return protocol === "https:" && (hostname === "leforem.be" || hostname.endsWith(".leforem.be")) ? url : null;
}

/** The country the NUTS codes name, when they all agree (NUTS uses EL for Greece and UK for the United Kingdom). */
function countryFromNuts(codes: string[]): string | null {
	const countries = new Set(
		codes.flatMap((code) => {
			const prefix = /^([A-Z]{2})/.exec(code.toUpperCase())?.[1];
			if (!prefix) return [];
			return prefix === "EL" ? "GR" : prefix === "UK" ? "GB" : prefix;
		}),
	);
	return countries.size === 1 ? ([...countries][0] ?? null) : null;
}

function employmentType(contract: string, regime: string): NormalizedListing["employmentType"] {
	if (/apprentissage|alternance|ifapme|efp/.test(contract)) return "apprenticeship";
	if (/int[ée]rim/.test(contract)) return "temporary";
	const full = /temps plein/.test(regime);
	const part = /temps partiel/.test(regime);
	return full && !part ? "full-time" : part && !full ? "part-time" : null;
}

export const leForem: SourceAdapter = {
	id: "le-forem",
	registryId: "le-forem",
	validBoard: (token) => BOARD.test(token),
	boardUrl: (board) => {
		const query = new URLSearchParams({ limit: String(PAGE_SIZE), order_by: "datedebutdiffusion desc" });
		if (board.token !== "latest") query.set("where", `search(titreoffre, "${board.token.replaceAll("-", " ")}")`);
		return `${RECORDS}?${query}`;
	},
	isComplete(raw) {
		const total = asNumber(asRecord(raw)?.total_count);
		return total !== null && total <= asArray(asRecord(raw)?.results).length;
	},
	countEntries(raw) {
		const results = asRecord(raw)?.results;
		return Array.isArray(results) ? results.length : null;
	},
	normalize(raw) {
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(raw)?.results)) {
			const offer = asRecord(entry);
			if (!offer) continue;
			const id = asString(offer.numerooffreforem, 60);
			const title = asString(offer.titreoffre, 300);
			const company = asString(offer.nomemployeur, 200);
			const listingUrl = foremUrl(offer.url);
			if (!id || !title || !company || !listingUrl) continue;
			const cities = values(offer.lieuxtravaillocalite);
			const regions = values(offer.lieuxtravailregion);
			const contract = asString(offer.typecontrat, 120)?.toLowerCase() ?? "";
			const regime = asString(offer.regimetravail, 120)?.toLowerCase() ?? "";
			const internship = looksLikeInternship(title) || /\bstag(e|iaire)\b/i.test(`${title} ${contract}`);
			out.push({
				externalId: id,
				title,
				company,
				kind: internship ? "internship" : "job",
				// Only an offer whose NUTS codes name one country is given that country.
				country: countryFromNuts(values(offer.lieuxtravailregionnuts, 10)),
				city: cities[0] ?? null,
				locations: cities.map((city, i) => [city, regions[i]].filter(Boolean).join(", ")).slice(0, 20),
				arrangement: null,
				employmentType: internship ? null : employmentType(contract, regime),
				team: null,
				description: "",
				skills: [],
				salary: null,
				postedAt: asIso(offer.datedebutdiffusion),
				deadline: null,
				// The date from which Le Forem stops showing the offer.
				expiresAt: asIso(offer.datefindiffusion),
				internship: null,
				listingUrl,
				applyUrl: listingUrl,
				sponsorship: [],
				applicantCount: null,
			});
		}
		return out;
	},
};
