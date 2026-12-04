import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { parseLocation } from "../location";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asNumber, asRecord, asString, looksLikeInternship } from "./types";

/**
 * Reed.co.uk Jobseeker API (reed.co.uk/developers/jobseeker, read 2026-12-04): `GET /api/1.0/search` with the
 * operator's key as the basic-auth user name.
 *
 * UNVERIFIED FIELD NAMES. The page lists the result fields only as labels ("Job Id", "Employer Name", "Job Title",
 * "Location Name", "Minimum Salary"...) and no public source showing the JSON was found, so this reads the
 * conventional camelCase names (`jobId`, `employerName`, `jobTitle`, `locationName`, `jobDescription`, `jobUrl`,
 * `date`, `expirationDate`) inside `results`. Before activation, compare one real response with the fixture and fix
 * the names. A response that does not match yields nothing, and the poller quarantines it ("no-yield") instead of
 * storing anything. An entry without a link to the job on Reed is skipped. Pay is not shown: the search result does
 * not state the currency or period.
 *
 * A "board" is one search: `data-analyst` (keywords) or `data-analyst.leeds` (keywords and a place). UK jobs only.
 * The registry entry `reed` is unreviewed: the terms for showing Reed's jobs in another product are not stated.
 */
const PAGE_SIZE = 100;
const BOARD = /^([a-z0-9][a-z0-9-]{0,50})(?:\.([a-z0-9][a-z0-9-]{0,40}))?$/;

export function reedBoard(token: string) {
	const match = BOARD.exec(token);
	if (!match) return null;
	return { keywords: (match[1] ?? "").replaceAll("-", " "), location: match[2]?.replaceAll("-", " ") ?? null };
}

/** Reed writes dates as dd/mm/yyyy in its web pages; ISO is accepted too. */
function reedDate(value: unknown): string | null {
	const text = asString(value, 40);
	if (!text) return null;
	const uk = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
	if (uk) return asIso(`${uk[3]}-${uk[2]}-${uk[1]}T00:00:00Z`);
	return asIso(text);
}

export const reed: SourceAdapter = {
	id: "reed",
	registryId: "reed",
	validBoard: (token) => reedBoard(token) !== null,
	boardUrl: (board) => {
		const parsed = reedBoard(board.token);
		const params = new URLSearchParams({ keywords: parsed?.keywords ?? "", resultsToTake: String(PAGE_SIZE) });
		if (parsed?.location) params.set("locationName", parsed.location);
		return `https://www.reed.co.uk/api/1.0/search?${params}`;
	},
	requestHeaders: (credentials) =>
		credentials.reedApiKey
			? { authorization: `Basic ${Buffer.from(`${credentials.reedApiKey}:`).toString("base64")}` }
			: null,
	isComplete(raw) {
		const body = asRecord(raw);
		const total = asNumber(body?.totalResults);
		return total !== null && total <= asArray(body?.results).length;
	},
	countEntries(raw) {
		const results = asRecord(raw)?.results;
		return Array.isArray(results) ? results.length : null;
	},
	normalize(raw) {
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(raw)?.results)) {
			const job = asRecord(entry);
			if (!job) continue;
			const id = asString(typeof job.jobId === "number" ? String(job.jobId) : job.jobId, 200);
			const title = asString(job.jobTitle, 300);
			const url = asHttpUrl(job.jobUrl);
			if (!id || !title || !url || !/^https:\/\/(www\.)?reed\.co\.uk\//.test(url)) continue;
			const placeText = asString(job.locationName, 200);
			const place = parseLocation(placeText ? `${placeText}, United Kingdom` : null);
			const description = htmlToPlainText(asString(job.jobDescription, 20_000) ?? "");
			const expires = reedDate(job.expirationDate);
			out.push({
				externalId: id,
				title,
				company: asString(job.employerName, 200) ?? "Employer not named",
				kind: looksLikeInternship(title) ? "internship" : "job",
				country: "GB",
				city: place.city ?? placeText,
				locations: placeText ? [placeText] : [],
				arrangement: place.arrangement,
				employmentType: null,
				team: null,
				description: description.slice(0, 60_000),
				skills: [],
				salary: null,
				postedAt: reedDate(job.date),
				deadline: expires ? expires.slice(0, 10) : null,
				expiresAt: expires,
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
