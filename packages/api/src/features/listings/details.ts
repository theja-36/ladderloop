import type { Board, SourceAdapter } from "./adapters/types";
import type { NormalizedListing, SponsorshipEvidence } from "@reactive-resume/schema/listings";

/** What is already stored for a listing of this board: the fields a detail call supplies. */
export type StoredDetail = {
	description: string;
	listingUrl: string;
	applyUrl: string | null;
	sponsorship: SponsorshipEvidence[];
	postedAt: string | null;
	expiresAt: string | null;
	employmentType: NormalizedListing["employmentType"];
	deadline: string | null;
};

export type DetailResult = {
	listings: NormalizedListing[];
	/** False when some new listings were left for a later read, so nothing absent from this read may be closed. */
	complete: boolean;
	fetched: number;
};

/**
 * For sources whose list omits the job text (SmartRecruiters), one extra request per NEW listing, a few per read.
 * Listings already stored keep their stored text and links, so an unchanged posting hashes the same and costs no
 * request. New listings beyond the per-read limit, or whose detail call failed, wait for a later read; the read is then
 * marked incomplete so nothing is closed because of it. `fetchDetail` returns null when the host budget is spent.
 */
export async function withDetails(
	listings: NormalizedListing[],
	adapter: SourceAdapter,
	board: Board,
	stored: Map<string, StoredDetail>,
	fetchDetail: (url: string) => Promise<unknown | null>,
): Promise<DetailResult> {
	const details = adapter.details;
	if (!details) return { listings, complete: true, fetched: 0 };
	const out: NormalizedListing[] = [];
	let complete = true;
	let fetched = 0;
	let stopped = false;
	for (const listing of listings) {
		const known = stored.get(listing.externalId);
		if (known) {
			// Only the fields the detail call supplies are taken from the store; the list's own fields stay current.
			const kept: NormalizedListing = { ...listing };
			for (const field of details.provides) Object.assign(kept, { [field]: known[field] });
			out.push(kept);
			continue;
		}
		const url = details.url(listing, board);
		if (stopped || !url || fetched >= details.maxPerRead) {
			complete = false;
			continue;
		}
		try {
			const raw = await fetchDetail(url);
			if (raw === null) {
				stopped = true;
				complete = false;
				continue;
			}
			fetched++;
			const merged = details.merge(listing, raw);
			if (merged) out.push(merged);
			else complete = false;
		} catch (error) {
			complete = false;
			// A rate limit or an outage stops further detail calls this read; one missing posting does not.
			if ((error as { httpStatus?: number | null })?.httpStatus !== 404) stopped = true;
		}
	}
	return { listings: out, complete, fetched };
}
