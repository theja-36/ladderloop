import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { parseLocation } from "../location";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asNumber, asRecord, asString, looksLikeInternship } from "./types";

/**
 * Arbeitnow job board API (arbeitnow.com/api/job-board-api and its blog post, read 2026-12-04): `GET` with no key, a page
 * of up to 300 jobs ordered by `created_at`, as `{ data: [...], links, meta }`. Jobs are mostly in Germany and Europe.
 * The terms in `meta.terms` ask for a link back and say commercial use needs a paid agreement, so the registry entry
 * `arbeitnow` is licence-required. A "board" is `latest` (all jobs) or `visa` (only jobs marked as offering visa
 * sponsorship, an Arbeitnow filter; LadderLoop still shows the posting's own words, never a promise).
 *
 * Only the first page is read: the feed is newest first, and an incomplete read never closes listings.
 */
const BOARDS = ["latest", "visa"] as const;

export const arbeitnow: SourceAdapter = {
	id: "arbeitnow",
	registryId: "arbeitnow",
	validBoard: (token) => (BOARDS as readonly string[]).includes(token),
	boardUrl: (board) =>
		board.token === "visa"
			? "https://www.arbeitnow.com/api/job-board-api?visa_sponsorship=true"
			: "https://www.arbeitnow.com/api/job-board-api",
	// One page of a longer feed: nothing absent from it may be closed.
	isComplete: (raw) => !asString(asRecord(asRecord(raw)?.links)?.next),
	countEntries(raw) {
		const data = asRecord(raw)?.data;
		return Array.isArray(data) ? data.length : null;
	},
	normalize(raw) {
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(raw)?.data)) {
			const job = asRecord(entry);
			if (!job) continue;
			const id = asString(job.slug, 200);
			const title = asString(job.title, 300);
			const company = asString(job.company_name, 200);
			const url = asHttpUrl(job.url);
			if (!id || !title || !company || !url || !/^https:\/\/(www\.)?arbeitnow\.com\//.test(url)) continue;
			const placeText = asString(job.location, 200);
			const remote = job.remote === true;
			const place = parseLocation(placeText);
			const description = htmlToPlainText(asString(job.description, 200_000) ?? "");
			const types = asArray(job.job_types)
				.flatMap((value) => asString(value, 60) ?? [])
				.map((value) => value.toLowerCase());
			const created = asNumber(job.created_at);
			out.push({
				externalId: id,
				title,
				company,
				kind: looksLikeInternship(title, ...types) ? "internship" : "job",
				country: place.country,
				city: place.city,
				locations: placeText ? [placeText] : [],
				arrangement: remote ? "remote" : place.arrangement,
				employmentType: types.some((type) => /full/.test(type))
					? "full-time"
					: types.some((type) => /part/.test(type))
						? "part-time"
						: null,
				team: null,
				description: description.slice(0, 60_000),
				skills: asArray(job.tags)
					.flatMap((value) => asString(value, 80) ?? [])
					.slice(0, 50),
				salary: null,
				// Seconds since 1970, as the example values show.
				postedAt: created && created > 1e9 && created < 1e11 ? new Date(created * 1000).toISOString() : null,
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
