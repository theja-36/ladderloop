import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { parseLocation } from "../location";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asNumber, asRecord, asString, looksLikeInternship } from "./types";

/**
 * Jobicy remote jobs API (jobicy.com/jobs-rss-feed and the API's own `friendlyNotice`, read 2026-12-04):
 * `GET https://jobicy.com/api/jobs?count=100&geo={slug}` with no key, `{ jobs: [...], nextCursor, hasMore }`. Remote
 * jobs only, from the last 7 days. The terms allow commercial use with credit to Jobicy and apply buttons that go to the
 * job URL Jobicy gives; closed jobs must be marked unavailable (the expiry date is kept for that).
 *
 * A "board" is one of Jobicy's place slugs, limited here to the UK and Europe (the product's focus): `uk`, `europe`,
 * `emea` or a European country such as `germany`.
 */
export const JOBICY_BOARDS = [
	"uk",
	"europe",
	"emea",
	"austria",
	"belgium",
	"bulgaria",
	"croatia",
	"cyprus",
	"czechia",
	"denmark",
	"estonia",
	"finland",
	"france",
	"germany",
	"greece",
	"hungary",
	"ireland",
	"italy",
	"latvia",
	"lithuania",
	"netherlands",
	"norway",
	"poland",
	"portugal",
	"romania",
	"serbia",
	"slovakia",
	"slovenia",
	"spain",
	"sweden",
	"switzerland",
	"ukraine",
] as const;

const PERIODS: Record<string, "year" | "month" | "hour"> = {
	yearly: "year",
	annual: "year",
	monthly: "month",
	hourly: "hour",
};

function salaryOf(job: Record<string, unknown>): NormalizedListing["salary"] {
	const currency = asString(job.salaryCurrency, 3)?.toUpperCase();
	const period = PERIODS[asString(job.salaryPeriod, 20)?.toLowerCase() ?? ""];
	const min = asNumber(job.salaryMin);
	const max = asNumber(job.salaryMax);
	if (!currency || !/^[A-Z]{3}$/.test(currency) || !period || (min === null && max === null)) return null;
	return { min, max, currency, period };
}

export const jobicy: SourceAdapter = {
	id: "jobicy",
	registryId: "jobicy",
	validBoard: (token) => (JOBICY_BOARDS as readonly string[]).includes(token),
	boardUrl: (board) => `https://jobicy.com/api/jobs?count=100&geo=${encodeURIComponent(board.token)}`,
	// The feed is cursor-paged; when more pages exist, nothing missing from this one may be closed.
	isComplete: (raw) => asRecord(raw)?.hasMore !== true,
	countEntries(raw) {
		const jobs = asRecord(raw)?.jobs;
		return Array.isArray(jobs) ? jobs.length : null;
	},
	normalize(raw) {
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(raw)?.jobs)) {
			const job = asRecord(entry);
			if (!job) continue;
			const id = asNumber(job.id) ?? asString(job.id, 40);
			const title = asString(job.jobTitle, 300);
			const company = asString(job.companyName, 200);
			const url = asHttpUrl(job.url);
			if (id === null || !title || !company || !url || !/^https:\/\/(www\.)?jobicy\.com\//.test(url)) continue;
			const places = (asString(job.jobGeo, 400) ?? "")
				.split(",")
				.map((part) => part.trim())
				.filter(Boolean)
				.slice(0, 20);
			// One named place can be read; a list of countries says only where remote hires are accepted.
			const place = places.length === 1 ? parseLocation(places[0]) : null;
			const types = asArray(job.jobType).flatMap((value) => asString(value, 40)?.toLowerCase() ?? []);
			const description = htmlToPlainText(asString(job.jobDescription, 200_000) ?? "");
			out.push({
				externalId: String(id),
				title,
				company,
				kind: looksLikeInternship(title, ...types) ? "internship" : "job",
				country: place?.country ?? null,
				city: null,
				locations: places,
				arrangement: "remote",
				employmentType: types.some((type) => /full/.test(type))
					? "full-time"
					: types.some((type) => /part/.test(type))
						? "part-time"
						: types.some((type) => /contract|freelance/.test(type))
							? "contract"
							: null,
				team: asArray(job.jobIndustry).flatMap((value) => asString(value, 200) ?? [])[0] ?? null,
				description: description.slice(0, 60_000),
				skills: [],
				salary: salaryOf(job),
				postedAt: asIso(job.pubDate),
				deadline: null,
				expiresAt: asIso(job.expiryDate),
				internship: null,
				listingUrl: url,
				// Jobicy's terms: the apply button goes to the job URL in the feed.
				applyUrl: url,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
