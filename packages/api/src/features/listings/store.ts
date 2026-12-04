import type { DbOrTx } from "@reactive-resume/db/client";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { and, eq, inArray } from "drizzle-orm";
import * as tables from "@reactive-resume/db/schema";
import { planUpsert } from "./lifecycle";
import { contentHash, dedupeKey } from "./text";

export type BoardReadResult = {
	inserted: number;
	updated: number;
	reopened: number;
	closed: number;
	missed: number;
	untrusted: "partial" | "suspicious-drop" | null;
};

const rowOf = (sourceId: string, isSample: boolean, listing: NormalizedListing, hash: string, now: Date) => ({
	sourceId,
	externalId: listing.externalId,
	dedupeKey: dedupeKey(listing),
	title: listing.title,
	company: listing.company,
	kind: listing.kind,
	country: listing.country,
	city: listing.city,
	locations: listing.locations,
	arrangement: listing.arrangement,
	employmentType: listing.employmentType,
	team: listing.team,
	description: listing.description,
	skills: listing.skills,
	salary: listing.salary,
	postedAt: listing.postedAt ? new Date(listing.postedAt) : null,
	deadline: listing.deadline,
	expiresAt: listing.expiresAt ? new Date(listing.expiresAt) : null,
	internship: listing.internship,
	listingUrl: listing.listingUrl,
	applyUrl: listing.applyUrl,
	sponsorship: listing.sponsorship,
	applicantCount: listing.applicantCount,
	isSample,
	contentHash: hash,
	lastSeenAt: now,
	lastCheckedAt: now,
});

/**
 * Applies one board read to the store. Shared across users. A listing's `first_seen_at` is never rewritten, a partial
 * read never closes anything (`planUpsert`), and a listing that returns after closing is reopened.
 */
export async function applyBoardRead(
	tx: DbOrTx,
	source: { id: string; isSample: boolean },
	listings: NormalizedListing[],
	complete: boolean,
	now: Date,
): Promise<BoardReadResult> {
	const existing = await tx
		.select({
			id: tables.jobListing.id,
			externalId: tables.jobListing.externalId,
			contentHash: tables.jobListing.contentHash,
			status: tables.jobListing.status,
			missingPolls: tables.jobListing.missingPolls,
		})
		.from(tables.jobListing)
		.where(eq(tables.jobListing.sourceId, source.id));
	const incoming = listings.map((listing) => ({
		listing,
		contentHash: contentHash({ ...listing, externalId: undefined }),
	}));
	const plan = planUpsert(
		existing.map((row) => ({ ...row, status: row.status === "closed" ? ("closed" as const) : ("open" as const) })),
		incoming,
		complete,
	);

	for (let start = 0; start < plan.inserts.length; start += 100) {
		await tx
			.insert(tables.jobListing)
			.values(
				plan.inserts.slice(start, start + 100).map((entry) => ({
					...rowOf(source.id, source.isSample, entry.listing, entry.contentHash, now),
					firstSeenAt: now,
				})),
			)
			.onConflictDoNothing();
	}
	let reopened = 0;
	let updated = 0;
	for (const entry of plan.seen) {
		const fields = rowOf(source.id, source.isSample, entry.incoming.listing, entry.incoming.contentHash, now);
		if (entry.reopened) reopened++;
		if (entry.changed) updated++;
		await tx
			.update(tables.jobListing)
			.set(
				entry.changed
					? { ...fields, status: "open", closedAt: null, missingPolls: 0 }
					: { lastSeenAt: now, lastCheckedAt: now, status: "open", closedAt: null, missingPolls: 0 },
			)
			.where(eq(tables.jobListing.id, entry.id));
	}
	let closed = 0;
	for (const entry of plan.missed) {
		if (entry.close) closed++;
		await tx
			.update(tables.jobListing)
			.set(
				entry.close
					? { missingPolls: entry.missingPolls, status: "closed", closedAt: now, lastCheckedAt: now }
					: { missingPolls: entry.missingPolls, lastCheckedAt: now },
			)
			.where(eq(tables.jobListing.id, entry.id));
	}
	return {
		inserted: plan.inserts.length,
		updated,
		reopened,
		closed,
		missed: plan.missed.length,
		untrusted: plan.untrusted,
	};
}

/**
 * The source said these listings are no longer open (NAV marks an ad INACTIVE in its change log). Only listings of
 * this board are touched, and only open ones.
 */
export async function closeListings(tx: DbOrTx, sourceId: string, externalIds: string[], now: Date) {
	if (!externalIds.length) return 0;
	const closed = await tx
		.update(tables.jobListing)
		.set({ status: "closed", closedAt: now, lastCheckedAt: now })
		.where(
			and(
				eq(tables.jobListing.sourceId, sourceId),
				eq(tables.jobListing.status, "open"),
				inArray(tables.jobListing.externalId, externalIds),
			),
		)
		.returning({ id: tables.jobListing.id });
	return closed.length;
}

/**
 * The source answered "not modified": nothing changed, so nothing is parsed, closed or counted as missing, but the open
 * listings were successfully checked just now and "last checked" must say so.
 */
export async function touchSource(tx: DbOrTx, sourceId: string, now: Date) {
	await tx
		.update(tables.jobListing)
		.set({ lastCheckedAt: now })
		.where(and(eq(tables.jobListing.sourceId, sourceId), eq(tables.jobListing.status, "open")));
}
