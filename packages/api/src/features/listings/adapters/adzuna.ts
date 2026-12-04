import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asNumber, asRecord, asString, looksLikeInternship } from "./types";

/**
 * Adzuna search API (developer.adzuna.com/docs/search, read 2026-12-04): `GET api.adzuna.com/v1/api/jobs/{country}/search/1`
 * with the operator's `app_id` and `app_key`. Field names follow the documented example response; the parser is
 * fixture-tested only, not checked against the live API.
 *
 * A "board" is one country and one search: `gb.data-analyst` reads UK listings for "data analyst". Adzuna returns only a
 * snippet of each description, so the listing links to Adzuna's page for the full text. Predicted salaries are left
 * out: only pay the employer published is shown. A licence is needed for a product that earns money (registry entry
 * `adzuna`, E-2); this is parsing code, not permission to read.
 */
const PAGE_SIZE = 50;

/**
 * The currency each UK and European Adzuna site publishes pay in. Adzuna's example response states no currency or
 * period; the example's figures are annual, so pay is read as yearly in the site's currency. Unverified against live
 * data for every country: compare one response per country before relying on pay, as for the rest of this parser.
 */
const CURRENCY: Record<string, string> = {
	GB: "GBP",
	IE: "EUR",
	DE: "EUR",
	FR: "EUR",
	NL: "EUR",
	BE: "EUR",
	AT: "EUR",
	ES: "EUR",
	IT: "EUR",
	PL: "PLN",
	CH: "CHF",
};
const BOARD = /^([a-z]{2})\.([a-z0-9][a-z0-9-]{0,60})$/;

export function adzunaBoard(token: string) {
	const match = BOARD.exec(token);
	if (!match) return null;
	return { country: match[1] ?? "", what: (match[2] ?? "").replaceAll("-", " ") };
}

export const adzuna: SourceAdapter = {
	id: "adzuna",
	registryId: "adzuna",
	validBoard: (token) => adzunaBoard(token) !== null,
	boardUrl: (board) => {
		const parsed = adzunaBoard(board.token);
		const params = new URLSearchParams({
			results_per_page: String(PAGE_SIZE),
			what: parsed?.what ?? "",
			"content-type": "application/json",
			sort_by: "date",
		});
		return `https://api.adzuna.com/v1/api/jobs/${parsed?.country ?? "gb"}/search/1?${params}`;
	},
	credentialQuery: (credentials) =>
		credentials.adzunaAppId && credentials.adzunaAppKey
			? { app_id: credentials.adzunaAppId, app_key: credentials.adzunaAppKey }
			: null,
	countEntries(raw) {
		const results = asRecord(raw)?.results;
		return Array.isArray(results) ? results.length : null;
	},
	normalize(raw, board) {
		const country = adzunaBoard(board.token)?.country.toUpperCase() ?? null;
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(raw)?.results)) {
			const job = asRecord(entry);
			if (!job) continue;
			const id = asString(typeof job.id === "number" ? String(job.id) : job.id, 200);
			const title = asString(job.title, 300);
			const url = asHttpUrl(job.redirect_url);
			if (!id || !title || !url) continue;
			const company = asString(asRecord(job.company)?.display_name, 200);
			const location = asRecord(job.location);
			const area = asArray(location?.area).filter((value): value is string => typeof value === "string");
			const place = asString(location?.display_name, 200);
			const description = htmlToPlainText(asString(job.description, 20_000) ?? "");
			const predicted = job.salary_is_predicted === 1 || job.salary_is_predicted === "1";
			const min = asNumber(job.salary_min);
			const max = asNumber(job.salary_max);
			const time = asString(job.contract_time, 40);
			out.push({
				externalId: id,
				title,
				company: company ?? "Employer not named",
				kind: looksLikeInternship(title) ? "internship" : "job",
				country,
				city: area.at(-1) ?? place,
				locations: place ? [place] : [],
				arrangement: null,
				employmentType: time === "full_time" ? "full-time" : time === "part_time" ? "part-time" : null,
				team: null,
				description: description.slice(0, 60_000),
				skills: [],
				// Only pay the employer published (never Adzuna's prediction), in the country site's currency.
				salary:
					!predicted && country && CURRENCY[country] && (min !== null || max !== null)
						? { min, max, currency: CURRENCY[country], period: "year" }
						: null,
				postedAt: asIso(job.created),
				deadline: null,
				internship: null,
				listingUrl: url,
				applyUrl: url,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
