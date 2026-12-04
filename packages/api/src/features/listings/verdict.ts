import type { ListingView } from "@reactive-resume/schema/listings";
import { postingSignals, postingVerdict, type PostingVerdict } from "@reactive-resume/utils/posting-signals";

/**
 * The fake-job screening label for a listing (D-079), worked out on the server so alerts and autopilot never act on a
 * listing with strong scam signs. The same signals the Discover screen shows.
 */
export function listingVerdict(listing: ListingView, now: Date): PostingVerdict {
	return postingVerdict(
		postingSignals(
			{
				company: listing.company,
				description: listing.description,
				postedAt: listing.postedAt,
				deadline: listing.deadline,
				hasPay: listing.salary !== null,
				hasLocation: Boolean(
					listing.city || listing.country || listing.locations.length || listing.arrangement === "remote",
				),
				lastCheckedAt: listing.lastCheckedAt,
				closed: listing.status === "closed",
				earlierClosed: listing.earlierClosed,
				alsoListed: listing.alsoListedBy.length,
			},
			now,
		),
	);
}

/** Open, a real (non-sample) listing, and not flagged with strong scam signs: the floor for any alert or preparation. */
export function isSafeToAct(listing: ListingView, now: Date): boolean {
	return !listing.isSample && listing.status === "open" && listingVerdict(listing, now) !== "strong-scam-signs";
}
