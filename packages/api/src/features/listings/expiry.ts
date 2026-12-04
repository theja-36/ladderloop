import { and, eq, isNotNull, lte } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";

/**
 * Closes open listings whose source-given expiry has passed (Himalayas requires removal on expiry). Runs every
 * scheduler tick; bounded by the index on `expires_at`. A closed listing stays in people's saved items and
 * applications, marked closed, and is no longer shown in Discover, alerts, digests or autopilot.
 */
export async function closeExpiredListings(now = new Date()) {
	const closed = await db
		.update(tables.jobListing)
		.set({ status: "closed", closedAt: now, lastCheckedAt: now })
		.where(
			and(
				eq(tables.jobListing.status, "open"),
				isNotNull(tables.jobListing.expiresAt),
				lte(tables.jobListing.expiresAt, now),
			),
		)
		.returning({ id: tables.jobListing.id });
	return { closed: closed.length };
}
