import type { DigestMatch } from "./digest-email";
import { and, asc, eq, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { listingQuerySchema } from "@reactive-resume/schema/listings";
import { ITEMS_PER_SEARCH, deliverPendingDigests, queueDigestEmail, toDigestItem } from "./digest-email";
import { listingService } from "./service";

const DAY_MS = 86_400_000;
const PER_TICK = 50;
const WINDOW_MS = { daily: DAY_MS, weekly: 7 * DAY_MS } as const;

/**
 * Writes an in-app notice for saved searches that gained new listings since they last ran. One bounded pass: at most
 * `PER_TICK` searches, each run once per window. A search whose matches are all sample listings produces no notice and
 * no email, so sample data never reads as a live alert. For people who opted in, the same matches are also queued as
 * one email per person per day and handed to the transport the operator chose (digest-email.ts); with no transport
 * configured the in-app notice is all that happens.
 */
export async function runSavedSearchDigests(now = new Date()): Promise<{ checked: number; notified: number }> {
	const due = await db
		.select()
		.from(tables.savedSearch)
		.where(
			and(
				ne(tables.savedSearch.notify, "off"),
				isNull(tables.savedSearch.pausedAt),
				or(
					isNull(tables.savedSearch.lastRunAt),
					sql`${tables.savedSearch.lastRunAt} <= ${new Date(now.getTime() - DAY_MS)}`,
				),
			),
		)
		.orderBy(asc(tables.savedSearch.lastRunAt))
		.limit(PER_TICK);
	let checked = 0;
	let notified = 0;
	const emailMatches = new Map<string, DigestMatch[]>();
	for (const search of due) {
		const window = WINDOW_MS[search.notify === "weekly" ? "weekly" : "daily"];
		const since = search.lastRunAt ?? search.createdAt;
		if (now.getTime() - since.getTime() < window) continue;
		checked++;
		const parsed = listingQuerySchema.safeParse(search.query);
		if (parsed.success) {
			try {
				const result = await listingService.search(search.userId, {
					tab: "search",
					sort: "newest",
					query: { ...parsed.data, newSince: since.toISOString() },
				});
				if (result.total > 0 && result.items.some((item) => !item.isSample)) {
					await db
						.insert(tables.careerNotification)
						.values({
							userId: search.userId,
							key: `digest:${search.id}:${now.toISOString().slice(0, 10)}`,
							notice: { type: "listings", count: result.total, name: search.name },
							url: "/dashboard/discover",
						})
						.onConflictDoNothing();
					notified++;
					const live = result.items.filter((item) => !item.isSample);
					const matches = emailMatches.get(search.userId) ?? [];
					matches.push({
						searchName: search.name,
						total: result.hasSample ? live.length : result.total,
						items: live.slice(0, ITEMS_PER_SEARCH).map((item) => toDigestItem(item)),
					});
					emailMatches.set(search.userId, matches);
				}
			} catch {
				// A failed run keeps its window open: the search is tried again on a later tick.
				continue;
			}
		}
		await db.update(tables.savedSearch).set({ lastRunAt: now }).where(eq(tables.savedSearch.id, search.id));
	}
	for (const [userId, matches] of emailMatches) {
		try {
			await queueDigestEmail(userId, matches, now);
		} catch {
			// The in-app notice already exists; a queueing failure must not stop other people's digests.
		}
	}
	await deliverPendingDigests(now).catch(() => undefined);
	return { checked, notified };
}
