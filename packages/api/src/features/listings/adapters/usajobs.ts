import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { parseLocation } from "../location";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asRecord, asString } from "./types";

/**
 * USAJOBS Search API (developer.usajobs.gov/api-reference/get-api-search): `GET data.usajobs.gov/api/search`.
 * US federal government announcements only. Reads need an operator-held key and the operator's contact address in the
 * `User-Agent` header, as the API requires; neither is stored in the database or sent anywhere else.
 *
 * A "board" here is one named query, not an employer. Only the documented `HiringPath` filter is used, with one value
 * per board, so no unverified multi-value syntax is relied on. Pay and who may apply are shown as the announcement
 * states them: lol never infers eligibility or a citizenship requirement. lol only reads listings; applying happens on
 * USAJOBS, and lol must never say an application was submitted to USAJOBS or an agency.
 *
 * Registry approval is `unreviewed`: this is parsing code, not permission to read.
 */
export const USAJOBS_BOARDS = ["student", "graduates"] as const;
const PAGE_SIZE = 500;

function remunerationOf(value: unknown): NormalizedListing["salary"] {
	const first = asRecord(asArray(value)[0]);
	if (!first) return null;
	const code = asString(first.RateIntervalCode, 8)?.toUpperCase();
	const period = code === "PA" ? "year" : code === "PH" ? "hour" : null;
	const min = Number(asString(first.MinimumRange, 24));
	const max = Number(asString(first.MaximumRange, 24));
	const hasMin = Number.isFinite(min) && asString(first.MinimumRange, 24) !== null;
	const hasMax = Number.isFinite(max) && asString(first.MaximumRange, 24) !== null;
	// Federal pay is published in US dollars; the response carries no currency field, so this is the one stated-by-context value.
	if (!period || (!hasMin && !hasMax)) return null;
	return { min: hasMin ? min : null, max: hasMax ? max : null, currency: "USD", period };
}

export const usajobs: SourceAdapter = {
	id: "usajobs",
	registryId: "usajobs",
	validBoard: (token) => (USAJOBS_BOARDS as readonly string[]).includes(token),
	boardUrl: (board) =>
		`https://data.usajobs.gov/api/search?HiringPath=${encodeURIComponent(board.token)}&ResultsPerPage=${PAGE_SIZE}&Page=1`,
	requestHeaders: (credentials) =>
		credentials.usajobsApiKey && credentials.usajobsContactEmail
			? { "user-agent": credentials.usajobsContactEmail, "authorization-key": credentials.usajobsApiKey }
			: null,
	isComplete(raw) {
		const result = asRecord(asRecord(raw)?.SearchResult);
		const all = Number(result?.SearchResultCountAll);
		const items = asArray(result?.SearchResultItems).length;
		return Number.isFinite(all) && all <= items;
	},
	countEntries(raw) {
		const items = asRecord(asRecord(raw)?.SearchResult)?.SearchResultItems;
		return Array.isArray(items) ? items.length : null;
	},
	normalize(raw) {
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(asRecord(raw)?.SearchResult)?.SearchResultItems)) {
			const job = asRecord(asRecord(entry)?.MatchedObjectDescriptor);
			if (!job) continue;
			const id = asString(job.PositionID, 200);
			const title = asString(job.PositionTitle, 300);
			const url = asHttpUrl(job.PositionURI);
			if (!id || !title || !url) continue;
			const places = asArray(job.PositionLocation)
				.map((place) => asString(asRecord(place)?.LocationName, 200))
				.filter((value): value is string => Boolean(value));
			const place = parseLocation(places[0] ?? null);
			const details = asRecord(asRecord(job.UserArea)?.Details);
			const whoMayApply = asString(asRecord(details?.WhoMayApply)?.Name, 300);
			const summary = htmlToPlainText(
				[asString(details?.JobSummary, 50_000), asString(job.QualificationSummary, 20_000)]
					.filter((part): part is string => Boolean(part))
					.join("\n\n"),
			);
			const description = whoMayApply
				? `Who may apply, as the announcement states it: ${whoMayApply}\n\n${summary}`
				: summary;
			const schedule = asString(asRecord(asArray(job.PositionSchedule)[0])?.Name, 60)?.toLowerCase() ?? "";
			const employmentType = /full/.test(schedule) ? "full-time" : /part/.test(schedule) ? "part-time" : null;
			const closes = asIso(job.ApplicationCloseDate);
			out.push({
				externalId: id,
				title,
				company: asString(job.OrganizationName, 200) ?? asString(job.DepartmentName, 200) ?? "US federal agency",
				kind: /\b(intern|internship|student trainee|pathways)\b/i.test(title) ? "internship" : "job",
				country: place.country,
				city: place.city,
				locations: places.slice(0, 20),
				arrangement: place.arrangement,
				employmentType,
				team: asString(job.DepartmentName, 200),
				description: description.slice(0, 60_000),
				skills: [],
				salary: remunerationOf(job.PositionRemuneration),
				postedAt: asIso(job.PublicationStartDate),
				deadline: closes ? closes.slice(0, 10) : null,
				internship: null,
				listingUrl: url,
				applyUrl: asHttpUrl(asArray(job.ApplyURI)[0]) ?? url,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
