import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { parseLocation } from "../location";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asNumber, asRecord, asString, looksLikeInternship } from "./types";

/**
 * Jooble REST API (help-center "REST API documentation", read 2026-12-04): `POST https://jooble.org/api/{key}` with a
 * JSON body (`keywords` and `location` required; `radius`, `salary`, `page`, `ResultOnPage`, `SearchMode`,
 * `companysearch` optional). A key works only for the country site it was issued on; the docs show only jooble.org
 * (US), so `https://{cc}.jooble.org/api/{key}` for other countries is UNVERIFIED. Free plan: 100 requests a day per
 * key per country, HTTP 429 beyond. No maximum for `ResultOnPage` is documented.
 *
 * UNVERIFIED FIELD NAMES: read from the docs' table and example (`totalCount`, `jobs[]` with `id`, `title`, `company`,
 * `location`, `snippet`, `salary`, `link`, `updated`, `source`, `type`); no key was available to call the API. A
 * response that does not match yields nothing and is quarantined ("no-yield").
 *
 * `salary` is free text ("{min} - {max} {currency}", period not stated), so pay stays null. `updated` has no time
 * zone in the docs' example; it is read as UTC. Only `snippet` text is returned, so the listing links to Jooble's
 * page (`link`, a Jooble redirect) for the full posting.
 *
 * A "board" is one country site and one search: `uk.data-analyst` or `uk.data-analyst.leeds`. Terms (jooble.org/info/
 * terms, effective 2019-01-08) do not mention the API and forbid republishing site content without written
 * permission; the /api/about page states no terms for commercial use, attribution or storage. Registry entry
 * `jooble` must stay unreviewed until Jooble confirms those in writing.
 */
const PAGE_SIZE = 100;

/** Country sites from jooble.org's country list (read 2026-12-04): UK and European subdomains only. */
const SITES: Record<string, { iso: string; name: string }> = {
	uk: { iso: "GB", name: "United Kingdom" },
	ie: { iso: "IE", name: "Ireland" },
	de: { iso: "DE", name: "Germany" },
	at: { iso: "AT", name: "Austria" },
	ch: { iso: "CH", name: "Switzerland" },
	fr: { iso: "FR", name: "France" },
	be: { iso: "BE", name: "Belgium" },
	nl: { iso: "NL", name: "Netherlands" },
	es: { iso: "ES", name: "Spain" },
	pt: { iso: "PT", name: "Portugal" },
	it: { iso: "IT", name: "Italy" },
	pl: { iso: "PL", name: "Poland" },
	cz: { iso: "CZ", name: "Czech Republic" },
	sk: { iso: "SK", name: "Slovakia" },
	hu: { iso: "HU", name: "Hungary" },
	ro: { iso: "RO", name: "Romania" },
	bg: { iso: "BG", name: "Bulgaria" },
	gr: { iso: "GR", name: "Greece" },
	hr: { iso: "HR", name: "Croatia" },
	rs: { iso: "RS", name: "Serbia" },
	ba: { iso: "BA", name: "Bosnia and Herzegovina" },
	ua: { iso: "UA", name: "Ukraine" },
	se: { iso: "SE", name: "Sweden" },
	dk: { iso: "DK", name: "Denmark" },
	no: { iso: "NO", name: "Norway" },
	fi: { iso: "FI", name: "Finland" },
};
const BOARD = /^([a-z]{2})\.([a-z0-9][a-z0-9-]{0,60})(?:\.([a-z0-9][a-z0-9-]{0,40}))?$/;
const LINK = /^https:\/\/([a-z]{2}\.)?jooble\.org\//;

export function joobleBoard(token: string) {
	const match = BOARD.exec(token);
	const site = match ? SITES[match[1] ?? ""] : undefined;
	if (!match || !site) return null;
	return {
		site: match[1] ?? "",
		country: site.iso,
		countryName: site.name,
		keywords: (match[2] ?? "").replaceAll("-", " "),
		location: match[3]?.replaceAll("-", " ") ?? null,
	};
}

/** ISO when an offset is given; the docs' example ("2023-09-15T12:55:35.3870000") has none and is read as UTC. */
function joobleDate(value: unknown): string | null {
	const text = asString(value, 64);
	if (!text) return null;
	const local = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d+)?$/.exec(text);
	if (local) return asIso(`${local[1]}Z`);
	return /(Z|[+-]\d{2}:?\d{2})$/.test(text) ? asIso(text) : null;
}

function employmentType(value: unknown): NormalizedListing["employmentType"] {
	const text = asString(value, 80)?.toLowerCase() ?? "";
	if (/\bfull[- ]?time\b/.test(text)) return "full-time";
	if (/\bpart[- ]?time\b/.test(text)) return "part-time";
	return null;
}

/** The key for one country site from `uk=KEY,de=KEY`; null when that site has none. */
export function joobleKeyFor(keys: string | undefined, site: string): string | null {
	for (const pair of (keys ?? "").split(",")) {
		const [name, ...rest] = pair.split("=");
		const key = rest.join("=").trim();
		if (name?.trim().toLowerCase() === site && key) return key;
	}
	return null;
}

export const jooble: SourceAdapter = {
	id: "jooble",
	registryId: "jooble",
	validBoard: (token) => joobleBoard(token) !== null,
	/** Without the key: `credentialUrl` adds it as the last path segment. */
	boardUrl: (board) => `https://${joobleBoard(board.token)?.site ?? "uk"}.jooble.org/api`,
	/** `location` is required by the docs, so a board without a place searches the whole country by name. */
	requestBody: (board: { token: string }) => {
		const parsed = joobleBoard(board.token);
		return {
			keywords: parsed?.keywords ?? "",
			location: parsed?.location ?? parsed?.countryName ?? "",
			page: 1,
			ResultOnPage: PAGE_SIZE,
		};
	},
	/** Jooble issues one key per country site: `JOOBLE_API_KEYS` lists them as `uk=KEY,de=KEY`. */
	credentialUrl: (url, credentials) => {
		const target = new URL(url);
		const site = target.hostname.split(".")[0] ?? "";
		const key = joobleKeyFor(credentials.joobleApiKeys, site);
		if (!key) return null;
		target.pathname = `/api/${encodeURIComponent(key)}`;
		return target.toString();
	},
	isComplete(raw) {
		const body = asRecord(raw);
		const total = asNumber(body?.totalCount);
		return total !== null && total <= asArray(body?.jobs).length;
	},
	countEntries(raw) {
		const jobs = asRecord(raw)?.jobs;
		return Array.isArray(jobs) ? jobs.length : null;
	},
	normalize(raw, board) {
		const country = joobleBoard(board.token)?.country ?? null;
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(raw)?.jobs)) {
			const job = asRecord(entry);
			if (!job) continue;
			const id = asString(typeof job.id === "number" ? String(job.id) : job.id, 200);
			const title = asString(job.title, 300);
			const url = asHttpUrl(job.link);
			if (!id || !title || !url || !LINK.test(url)) continue;
			const placeText = asString(job.location, 200);
			const place = parseLocation(placeText);
			const description = htmlToPlainText(asString(job.snippet, 20_000) ?? "");
			out.push({
				externalId: id,
				title,
				company: asString(job.company, 200) ?? "Employer not named",
				kind: looksLikeInternship(title) ? "internship" : "job",
				country,
				city: place.city ?? placeText?.slice(0, 120) ?? null,
				locations: placeText ? [placeText] : [],
				arrangement: place.arrangement,
				employmentType: employmentType(job.type),
				team: null,
				description: description.slice(0, 60_000),
				skills: [],
				salary: null,
				postedAt: joobleDate(job.updated),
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
