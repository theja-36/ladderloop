import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { countryFromText } from "../location";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asNumber, asRecord, asString, looksLikeInternship } from "./types";

/**
 * Recruitee Careers Site API (docs.recruitee.com/reference/offers, read 2026-12-04): `GET
 * https://{company}.recruitee.com/api/offers/` with no key, `{ offers: [...] }`, an employer's published offers.
 * Recruitee is common with Dutch and other European employers. Field names come from the reference; the adapter is not
 * checked against a live board. A "board" is the employer's Recruitee subdomain.
 */
const BOARD = /^[a-z0-9][a-z0-9-]{0,62}$/;

const TYPES: Record<string, NormalizedListing["employmentType"]> = {
	fulltime: "full-time",
	full_time: "full-time",
	parttime: "part-time",
	part_time: "part-time",
	contract: "contract",
	freelance: "contract",
	temporary: "temporary",
	apprenticeship: "apprenticeship",
};

/** Recruitee writes times as "2026-11-02 10:00:00 UTC". */
const recruiteeTime = (value: unknown) =>
	asIso(asString(value, 64)?.replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) UTC$/, "$1T$2Z"));

function salaryOf(value: unknown): NormalizedListing["salary"] {
	const salary = asRecord(value);
	if (!salary) return null;
	const period = asString(salary.period, 20)?.toLowerCase() ?? "";
	const mapped = /year|annual/.test(period)
		? "year"
		: /month/.test(period)
			? "month"
			: /hour/.test(period)
				? "hour"
				: null;
	const currency = asString(salary.currency, 3)?.toUpperCase();
	const toNumber = (amount: unknown) =>
		asNumber(amount) ?? (asString(amount, 20) ? Number(asString(amount, 20)) : null);
	const min = toNumber(salary.min);
	const max = toNumber(salary.max);
	const clean = (amount: number | null) => (amount !== null && Number.isFinite(amount) && amount > 0 ? amount : null);
	if (!mapped || !currency || !/^[A-Z]{3}$/.test(currency) || (clean(min) === null && clean(max) === null)) return null;
	return { min: clean(min), max: clean(max), currency, period: mapped };
}

export const recruitee: SourceAdapter = {
	id: "recruitee",
	registryId: "recruitee",
	validBoard: (token) => BOARD.test(token),
	boardUrl: (board) => `https://${board.token}.recruitee.com/api/offers/`,
	countEntries(raw) {
		const offers = asRecord(raw)?.offers;
		return Array.isArray(offers) ? offers.length : null;
	},
	normalize(raw, board) {
		const out: NormalizedListing[] = [];
		const host = `https://${board.token}.recruitee.com/`;
		for (const entry of asArray(asRecord(raw)?.offers)) {
			const offer = asRecord(entry);
			if (!offer) continue;
			const id = asNumber(offer.id) ?? asString(offer.id, 60);
			const title = asString(offer.title, 300);
			const company = asString(offer.company_name, 200);
			const url = asHttpUrl(offer.careers_url);
			if (id === null || !title || !company || !url) continue;
			const places = asArray(offer.locations)
				.map(asRecord)
				.filter((value): value is Record<string, unknown> => value !== null);
			const first = places[0];
			const code = asString(first?.country_code, 2)?.toUpperCase() ?? null;
			const country = code && /^[A-Z]{2}$/.test(code) ? code : countryFromText(asString(first?.country, 80) ?? "");
			const type = asString(offer.employment_type_code, 40)?.toLowerCase() ?? "";
			const description = htmlToPlainText(
				[asString(offer.description, 150_000), asString(offer.requirements, 50_000)].filter(Boolean).join("\n"),
			);
			const apply = asHttpUrl(offer.careers_apply_url);
			out.push({
				externalId: String(id),
				title,
				company,
				kind: type === "internship" || looksLikeInternship(title) ? "internship" : "job",
				country: country === "UK" ? "GB" : country,
				city: asString(first?.city, 120),
				locations: places
					.map((place) => [asString(place.city, 120), asString(place.country, 80)].filter(Boolean).join(", "))
					.filter(Boolean)
					.slice(0, 20),
				arrangement: offer.remote === true ? "remote" : offer.hybrid === true ? "hybrid" : null,
				employmentType: TYPES[type] ?? null,
				team: asString(offer.department, 200),
				description: description.slice(0, 60_000),
				skills: [],
				salary: salaryOf(offer.salary),
				postedAt: recruiteeTime(offer.published_at) ?? recruiteeTime(offer.created_at),
				deadline: null,
				internship: null,
				listingUrl: url,
				// Only an apply link on the employer's own Recruitee site is used.
				applyUrl: apply?.startsWith(host) ? apply : url,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
