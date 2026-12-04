import type { DigestItem } from "./digest-email";
import type { ListingView } from "@reactive-resume/schema/listings";
import { and, asc, count, eq, gte, isNull, like, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { listingQuerySchema } from "@reactive-resume/schema/listings";
import { APP_NAME } from "@reactive-resume/utils/brand";
import { lockUser } from "../documents/ownership";
import { sendPush } from "../push/service";
import { canEmailUser, deliverPendingDigests, ITEMS_PER_SEARCH, toDigestItem, unsubscribeUrl } from "./digest-email";
import { listingService } from "./service";
import { isSafeToAct } from "./verdict";

/**
 * Instant alerts (docs/product-v6/alerts-and-autopilot.md). After sources are read, listings that are new since a
 * person turned `instant` on are checked against their saved searches, and one message per person per run tells them
 * about the matches. Same safety rules as the digest: email only when the person turned email on and verified the
 * address, one-click unsubscribe, no private data in the subject, an hourly cap, and never an alert for a closed
 * listing, a sample listing or one with strong scam signs.
 */

/** Listings first seen within this window of a run are candidates, so a slow read that commits late is not missed. */
export const ALERT_LOOKBACK_MS = 6 * 3_600_000;
const USERS_PER_TICK = 100;
const MAX_NEW_PER_RUN = 50;
const SEARCH_PAGES = 3;

export type AlertPayload = { title: string; body: string; url: string; count: number };

/**
 * The push channel (phones through Expo, browsers through Web Push). It gets a count and a link only: the words on
 * the device are fixed ("New matches"), never the job or employer. A person with no device turned on gets nothing.
 */
export type AlertPushChannel = {
	name: "push";
	/** True when the provider accepted the message. Must not throw for a person without a subscription. */
	send(userId: string, alert: AlertPayload): Promise<boolean>;
};
export const alertPushChannel: AlertPushChannel | null = {
	name: "push",
	send: async (userId, alert) => (await sendPush(userId, { kind: "matches", count: alert.count, url: alert.url })) > 0,
};

type Deps = { push?: AlertPushChannel | null; runId?: string };
export type AlertRunResult = { users: number; alerted: number; emailed: number; capped: number };

const escapeHtml = (value: string) =>
	value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/** The subject carries no title, company or name: only a count. */
export function renderAlert(items: DigestItem[], total: number, searchNames: string[], unsubscribe: string) {
	const subject = `${APP_NAME}: ${total} new ${total === 1 ? "match" : "matches"} for you`;
	const base = env.APP_URL;
	const lines = [`New listings that match ${searchNames.length === 1 ? "a saved search" : "your saved searches"}.`, ""];
	const blocks: string[] = [];
	for (const item of items) {
		const detail = [item.company, item.place, item.pay ?? "Pay not published"].filter(Boolean).join(" · ");
		lines.push(`- ${item.title}: ${detail}`);
		blocks.push(
			`<li style="margin:4px 0"><strong>${escapeHtml(item.title)}</strong><br><span style="color:#555">${escapeHtml(detail)}</span></li>`,
		);
	}
	if (total > items.length) {
		const more = `…and ${total - items.length} more in Discover`;
		lines.push(more);
		blocks.push(`<li style="list-style:none;color:#555">${escapeHtml(more)}</li>`);
	}
	const discover = `${base}/dashboard/discover`;
	lines.push(
		"",
		`Open Discover: ${discover}`,
		"",
		"Why you got this: you chose instant alerts for a saved search and turned on email. Listings are shown as their sources published them; a match is not a promise of an interview or a job.",
		`Stop these emails now: ${unsubscribe}`,
	);
	const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:16px;color:#111"><h1 style="font-size:20px">New matches</h1><ul style="padding-left:18px;margin:0">${blocks.join("")}</ul><p style="margin-top:24px"><a href="${escapeHtml(discover)}">Open Discover</a></p><p style="color:#666;font-size:13px">You're getting this because you chose instant alerts for a saved search and turned on email. Listings are shown as their sources published them; a match is not a promise of an interview or a job.</p><p style="color:#666;font-size:13px"><a href="${escapeHtml(unsubscribe)}">Stop these emails</a></p></body></html>`;
	return { subject, text: lines.join("\n"), html };
}

/** New, still-open, non-sample matches of one person's instant searches, each listing once, scam-flagged ones left out. */
async function newMatches(
	userId: string,
	searches: (typeof tables.savedSearch.$inferSelect)[],
	now: Date,
): Promise<Map<string, { view: ListingView; searchNames: string[] }>> {
	const found = new Map<string, { view: ListingView; searchNames: string[] }>();
	for (const search of searches) {
		const parsed = listingQuerySchema.safeParse(search.query);
		if (!parsed.success) continue;
		const since = new Date(
			Math.max(search.instantSince?.getTime() ?? 0, search.createdAt.getTime(), now.getTime() - ALERT_LOOKBACK_MS),
		);
		for (let page = 0; page < SEARCH_PAGES; page++) {
			const result = await listingService.search(userId, {
				tab: "search",
				sort: "newest",
				page,
				query: { ...parsed.data, newSince: since.toISOString() },
			});
			for (const view of result.items) {
				if (!isSafeToAct(view, now)) continue;
				const existing = found.get(view.id);
				if (existing) existing.searchNames.push(search.name);
				else found.set(view.id, { view, searchNames: [search.name] });
			}
			if (result.items.length < result.pageSize) break;
		}
	}
	return found;
}

/**
 * One bounded pass over people with an `instant` search. A listing alerts a person once (`listing_alert`), a run sends
 * a person at most one message however many searches matched, and the hourly cap limits email, not the in-app notice.
 */
export async function runInstantAlerts(now = new Date(), deps: Deps = {}): Promise<AlertRunResult> {
	const result: AlertRunResult = { users: 0, alerted: 0, emailed: 0, capped: 0 };
	// Cheap exit: nothing was first seen recently, so nothing can be new.
	const [recent] = await db
		.select({ total: count() })
		.from(tables.jobListing)
		.where(
			and(
				eq(tables.jobListing.isSample, false),
				eq(tables.jobListing.status, "open"),
				gte(tables.jobListing.firstSeenAt, new Date(now.getTime() - ALERT_LOOKBACK_MS)),
			),
		);
	if (!recent?.total) return result;

	const searches = await db
		.select()
		.from(tables.savedSearch)
		.where(and(eq(tables.savedSearch.notify, "instant"), isNull(tables.savedSearch.pausedAt)))
		// Whoever was checked longest ago goes first, so everyone is reached over a few ticks, not only the same few.
		.orderBy(sql`${tables.savedSearch.lastRunAt} asc nulls first`, asc(tables.savedSearch.createdAt))
		.limit(USERS_PER_TICK * 20);
	const byUser = new Map<string, typeof searches>();
	for (const search of searches) byUser.set(search.userId, [...(byUser.get(search.userId) ?? []), search]);

	const runId = deps.runId ?? `${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
	const push = deps.push === undefined ? alertPushChannel : deps.push;
	let handled = 0;
	for (const [userId, own] of byUser) {
		if (handled++ >= USERS_PER_TICK) break;
		try {
			const matches = await newMatches(userId, own, now);
			if (matches.size === 0) {
				await db
					.update(tables.savedSearch)
					.set({ lastRunAt: now })
					.where(and(eq(tables.savedSearch.userId, userId), eq(tables.savedSearch.notify, "instant")));
				continue;
			}
			const fresh = [...matches.values()].slice(0, MAX_NEW_PER_RUN);
			const outcome = await db.transaction(async (tx) => {
				await lockUser(tx, userId);
				// The insert is the claim: only listings this run recorded are alerted, so two workers never both alert one.
				const recorded = await tx
					.insert(tables.listingAlert)
					.values(fresh.map((entry) => ({ userId, listingId: entry.view.id, batchKey: runId })))
					.onConflictDoNothing()
					.returning({ listingId: tables.listingAlert.listingId });
				const keep = new Set(recorded.map((row) => row.listingId));
				const alerted = fresh.filter((entry) => keep.has(entry.view.id));
				if (alerted.length === 0) return null;
				const names = [...new Set(alerted.flatMap((entry) => entry.searchNames))];
				await tx
					.insert(tables.careerNotification)
					.values({
						userId,
						key: `instant:${runId}`,
						notice: { type: "listings", count: alerted.length, name: names.join(", ").slice(0, 200) },
						url: "/dashboard/discover",
					})
					.onConflictDoNothing();
				let email: "queued" | "capped" | "none" = "none";
				if (env.DIGEST_EMAIL_MODE !== "off" && env.INSTANT_ALERTS_PER_HOUR > 0 && (await canEmailUser(userId))) {
					const [sentLastHour] = await tx
						.select({ total: count() })
						.from(tables.listingEmailDelivery)
						.where(
							and(
								eq(tables.listingEmailDelivery.userId, userId),
								like(tables.listingEmailDelivery.key, "alert:%"),
								gte(tables.listingEmailDelivery.createdAt, new Date(now.getTime() - 3_600_000)),
								sql`${tables.listingEmailDelivery.status} not in ('skipped', 'gave-up')`,
							),
						);
					if ((sentLastHour?.total ?? 0) >= env.INSTANT_ALERTS_PER_HOUR) email = "capped";
					else {
						const message = renderAlert(
							alerted.slice(0, ITEMS_PER_SEARCH).map((entry) => toDigestItem(entry.view)),
							alerted.length,
							names,
							unsubscribeUrl(userId),
						);
						const queued = await tx
							.insert(tables.listingEmailDelivery)
							.values({
								userId,
								key: `alert:${runId}`,
								createdAt: now,
								listingCount: alerted.length,
								message: { ...message, unsubscribeUrl: unsubscribeUrl(userId) },
							})
							.onConflictDoNothing()
							.returning({ id: tables.listingEmailDelivery.id });
						if (queued.length) email = "queued";
					}
				}
				await tx
					.update(tables.savedSearch)
					.set({ lastRunAt: now })
					.where(and(eq(tables.savedSearch.userId, userId), eq(tables.savedSearch.notify, "instant")));
				return { count: alerted.length, email, names };
			});
			if (!outcome) continue;
			result.users++;
			result.alerted += outcome.count;
			if (outcome.email === "queued") result.emailed++;
			if (outcome.email === "capped") result.capped++;
			if (push)
				await push
					.send(userId, {
						title: outcome.count === 1 ? "1 new match" : `${outcome.count} new matches`,
						body: `From ${outcome.names.join(", ")}`.slice(0, 140),
						url: "/dashboard/discover",
						count: outcome.count,
					})
					.catch(() => false);
		} catch {
			// One person's failure must not stop the others. Nothing was recorded for them, so a later tick retries.
		}
	}
	if (result.emailed > 0) await deliverPendingDigests(now).catch(() => undefined);
	return result;
}
