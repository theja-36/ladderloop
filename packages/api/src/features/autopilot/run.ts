import type { SendDeps } from "./send";
import type { AutopilotItemState, AutopilotRunResult, AutopilotWhy } from "@reactive-resume/schema/autopilot";
import type { ListingQuery, ListingView } from "@reactive-resume/schema/listings";
import { ORPCError } from "@orpc/client";
import { and, asc, count, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { listingQuerySchema } from "@reactive-resume/schema/listings";
import { findTrackedPosting } from "../applications/duplicates";
import { listingService } from "../listings/service";
import { isSafeToAct } from "../listings/verdict";
import { sendPush } from "../push/service";
import { modelDrafter, type AiDrafter } from "./ai-draft";
import { prepareOne, queueIt } from "./prepare";
import { inQuietHours, settingsAllow, strengthOf } from "./rules";
import { readSettingsRow, toSettings } from "./settings";

/**
 * The autopilot run. It looks at listings that are new since the person turned autopilot on and match one of their
 * saved searches, and prepares an application for each one that passes every check, up to their daily limit. It reads
 * only the listings store (no network), prepares only, and re-reads the kill switch before every item.
 */

const DAY_MS = 86_400_000;
export const LOOKBACK_MS = 3 * DAY_MS;
const MIN_INTERVAL_MS = 10 * 60_000;
export const MANUAL_INTERVAL_MS = 10 * 60_000;
const USERS_PER_TICK = 20;
/** One scheduled run prepares at most this many for one person, so a backlog is spread over ticks. */
const PER_RUN = 3;
const PER_MANUAL_RUN = 10;
const SEARCH_PAGES = 2;

export type RunDeps = { ai?: AiDrafter | null; signal?: AbortSignal; send?: SendDeps };

type Candidate = { view: ListingView; searchNames: string[]; queries: ListingQuery[] };

const LABELS: Record<string, string> = {
	roles: "Role",
	kind: "Type",
	country: "Country",
	city: "City",
	arrangement: "Work arrangement",
	"employment-type": "Employment type",
	sponsorship: "Sponsorship",
	salary: "Pay",
	posted: "Posted",
	skills: "Skills",
};
const label = (id: string) => LABELS[id] ?? id.charAt(0).toUpperCase() + id.slice(1).replaceAll("-", " ");

/** Reads the kill switch fresh. Used before every item, so pausing stops a run that is already going. */
async function stopped(userId: string): Promise<boolean> {
	const settings = toSettings(await readSettingsRow(userId));
	return !settings.enabled || settings.paused;
}

async function candidates(userId: string, since: Date): Promise<Candidate[]> {
	const searches = await db
		.select()
		.from(tables.savedSearch)
		.where(and(eq(tables.savedSearch.userId, userId), isNull(tables.savedSearch.pausedAt)))
		.orderBy(asc(tables.savedSearch.createdAt))
		.limit(20);
	const found = new Map<string, Candidate>();
	for (const search of searches) {
		const parsed = listingQuerySchema.safeParse(search.query);
		if (!parsed.success) continue;
		for (let page = 0; page < SEARCH_PAGES; page++) {
			const result = await listingService.search(userId, {
				tab: "search",
				sort: "newest",
				page,
				query: { ...parsed.data, newSince: since.toISOString() },
			});
			for (const view of result.items) {
				const existing = found.get(view.id);
				if (existing) {
					existing.searchNames.push(search.name);
					existing.queries.push(parsed.data);
				} else found.set(view.id, { view, searchNames: [search.name], queries: [parsed.data] });
			}
			if (result.items.length < result.pageSize) break;
		}
	}
	return [...found.values()].sort((a, b) => Date.parse(b.view.firstSeenAt) - Date.parse(a.view.firstSeenAt));
}

function whyOf(
	view: ListingView,
	names: string[],
	explanation: Awaited<ReturnType<typeof listingService.explainAgainst>>,
) {
	const reasons = (explanation?.reasons ?? []).map((check) => `${label(check.id)}: ${check.evidence ?? "met"}`);
	const gaps = (explanation?.gaps ?? []).map((check) => `${label(check.id)}: ${check.evidence ?? "not met"}`);
	const unknowns = (explanation?.unknowns ?? []).map((check) => `${label(check.id)}: the listing does not say`);
	const lead = reasons.slice(0, 3).join("; ");
	const place = [view.city, view.country].filter(Boolean).join(", ");
	const sentence = `Prepared because ${view.title} at ${view.company}${place ? ` (${place})` : ""} is new and matches your saved search ${names.map((name) => `“${name}”`).join(", ")}${lead ? `: ${lead}` : ""}.`;
	return { sentence, reasons, gaps, unknowns };
}

/** Prepares for one person. `manual` raises the per-run limit and is rate limited by the caller. */
export async function runAutopilotForUser(
	userId: string,
	now = new Date(),
	options: { manual?: boolean } & RunDeps = {},
): Promise<AutopilotRunResult> {
	const skip = (reason: string): AutopilotRunResult => ({
		status: "skipped",
		reason,
		prepared: 0,
		needsInput: 0,
		considered: 0,
	});
	const row = await readSettingsRow(userId);
	const settings = toSettings(row);
	if (!settings.enabled) return skip("off");
	if (settings.paused) return skip("paused");
	if (inQuietHours(settings.quietHours, now)) return skip("quiet-hours");

	const [{ used }] = (await db
		.select({ used: count() })
		.from(tables.autopilotItem)
		.where(
			and(
				eq(tables.autopilotItem.userId, userId),
				gte(tables.autopilotItem.createdAt, new Date(now.getTime() - DAY_MS)),
			),
		)) as [{ used: number }];
	let remaining = settings.maxPerDay - used;
	if (remaining <= 0) return skip("daily-limit");

	// A queue that was full may have room now: items waiting for it are queued first.
	await requeueWaiting(userId, now);

	const enabledAt = row?.enabledAt ?? new Date(now.getTime() - LOOKBACK_MS);
	const since = new Date(Math.max(enabledAt.getTime(), now.getTime() - LOOKBACK_MS));
	const pool = await candidates(userId, since);
	const alreadyItems = new Set(
		(
			await db
				.select({ listingId: tables.autopilotItem.listingId })
				.from(tables.autopilotItem)
				.where(
					and(
						eq(tables.autopilotItem.userId, userId),
						inArray(
							tables.autopilotItem.listingId,
							pool.map((entry) => entry.view.id),
						),
					),
				)
		).map((entry) => entry.listingId),
	);
	const ai = options.ai === undefined ? modelDrafter : options.ai;
	const limit = Math.min(remaining, options.manual ? PER_MANUAL_RUN : PER_RUN);
	const result: AutopilotRunResult = {
		status: "ran",
		reason: null,
		prepared: 0,
		needsInput: 0,
		considered: pool.length,
	};

	for (const candidate of pool) {
		if (result.prepared + result.needsInput >= limit || remaining <= 0) break;
		const { view } = candidate;
		if (alreadyItems.has(view.id)) continue;
		if (!isSafeToAct(view, now)) continue;
		if (view.userState || view.applicationId) continue;
		if (await findTrackedPosting(db, userId, view.listingUrl)) continue;
		// Strength is judged against the saved search that found it (the best one when several did).
		let best: {
			strength: ReturnType<typeof strengthOf>;
			explanation: NonNullable<Awaited<ReturnType<typeof listingService.explainAgainst>>>;
		} | null = null;
		for (const query of candidate.queries) {
			const explanation = await listingService.explainAgainst(userId, view.id, query, now);
			if (!explanation) continue;
			const strength = strengthOf(explanation);
			if (!best || strength === "strong" || (strength === "good" && best.strength === "any"))
				best = { strength, explanation };
		}
		if (!best) continue;
		if (settingsAllow(settings, view, best.strength)) continue;
		// The kill switch is read again here, before anything is created.
		if (await stopped(userId)) return { ...result, status: "ran", reason: "paused" };
		const text = whyOf(view, [...new Set(candidate.searchNames)], best.explanation);
		const why: AutopilotWhy = {
			...text,
			searchNames: [...new Set(candidate.searchNames)],
			strength: best.strength,
			sponsorRegister: best.explanation.sponsorRegister ?? null,
		};
		const prepared = await prepareOne(
			{ userId, view, why },
			{
				ai,
				now,
				maxPerDay: settings.maxPerDay,
				settings,
				...(options.send ? { send: options.send } : {}),
				...(options.signal ? { signal: options.signal } : {}),
			},
		);
		if (prepared.outcome !== "prepared") continue;
		remaining--;
		const state: AutopilotItemState = prepared.state;
		if (state === "needs-input") result.needsInput++;
		else if (state === "ready") result.prepared++;
	}

	await db.update(tables.autopilotSettings).set({ lastRunAt: now }).where(eq(tables.autopilotSettings.userId, userId));
	const total = result.prepared + result.needsInput;
	if (total > 0)
		await db
			.insert(tables.careerNotification)
			.values({
				userId,
				key: `autopilot:${now.getTime().toString(36)}:${userId.slice(0, 8)}`,
				notice: { type: "autopilot", count: total },
				url: "/dashboard/autopilot",
			})
			.onConflictDoNothing();
	if (total > 0 && !options.manual)
		await sendPush(userId, { kind: "autopilot", count: total, url: "/dashboard/autopilot" }, { now }).catch(() => 0);
	return result;
}

/** Items that were waiting for room in a full queue. */
async function requeueWaiting(userId: string, now: Date) {
	const waiting = await db
		.select({
			id: tables.autopilotItem.id,
			applicationId: tables.autopilotItem.applicationId,
			questions: tables.autopilotItem.questions,
		})
		.from(tables.autopilotItem)
		.where(and(eq(tables.autopilotItem.userId, userId), eq(tables.autopilotItem.state, "needs-input")))
		.limit(10);
	for (const item of waiting) {
		if (!item.applicationId) continue;
		if (!item.questions.some((question) => question.kind === "queue-full" && !question.answered)) continue;
		if (item.questions.some((question) => question.blocking && !question.answered && question.kind !== "queue-full"))
			continue;
		const state = await queueIt(userId, item.id, item.applicationId, now);
		if (state === "ready")
			await db
				.update(tables.autopilotItem)
				.set({
					state: "ready",
					questions: item.questions.map((question) =>
						question.kind === "queue-full" ? { ...question, answered: true } : question,
					),
				})
				.where(and(eq(tables.autopilotItem.id, item.id), eq(tables.autopilotItem.userId, userId)));
	}
}

/**
 * `runNow`: one person, on request. Limited to one run per ten minutes (claimed in the database, so two taps or two
 * servers cannot both pass), on top of the route's own rate limit.
 */
export async function runNow(userId: string, now = new Date(), deps: RunDeps = {}): Promise<AutopilotRunResult> {
	const settings = toSettings(await readSettingsRow(userId));
	const skipped = (reason: string): AutopilotRunResult => ({
		status: "skipped",
		reason,
		prepared: 0,
		needsInput: 0,
		considered: 0,
	});
	// Reasons it would skip anyway are reported without using up the ten-minute slot.
	if (!settings.enabled) return skipped("off");
	if (settings.paused) return skipped("paused");
	if (inQuietHours(settings.quietHours, now)) return skipped("quiet-hours");
	const claimed = await db
		.update(tables.autopilotSettings)
		.set({ lastManualRunAt: now })
		.where(
			and(
				eq(tables.autopilotSettings.userId, userId),
				or(
					isNull(tables.autopilotSettings.lastManualRunAt),
					lte(tables.autopilotSettings.lastManualRunAt, new Date(now.getTime() - MANUAL_INTERVAL_MS)),
				),
			),
		)
		.returning({ userId: tables.autopilotSettings.userId });
	if (claimed.length === 0)
		throw new ORPCError("TOO_MANY_REQUESTS", {
			message: "Autopilot just ran. You can ask it to run again in a few minutes.",
			data: { reason: "autopilot-rate-limit" },
		});
	return runAutopilotForUser(userId, now, { manual: true, ...deps });
}

/**
 * The scheduled pass, called after sources are read. Bounded (a few people per tick, a few items each), each person's
 * run is claimed in the database first so two workers never run the same person, and nothing is spent on people with
 * autopilot off or paused.
 */
export async function runAutopilot(
	now = new Date(),
	deps: RunDeps = {},
): Promise<{ users: number; prepared: number; needsInput: number }> {
	const due = await db
		.select({ userId: tables.autopilotSettings.userId })
		.from(tables.autopilotSettings)
		.where(
			and(
				eq(tables.autopilotSettings.enabled, true),
				isNull(tables.autopilotSettings.pausedAt),
				or(
					isNull(tables.autopilotSettings.lastRunAt),
					lte(tables.autopilotSettings.lastRunAt, new Date(now.getTime() - MIN_INTERVAL_MS)),
				),
			),
		)
		.orderBy(sql`${tables.autopilotSettings.lastRunAt} asc nulls first`)
		.limit(USERS_PER_TICK);
	const total = { users: 0, prepared: 0, needsInput: 0 };
	for (const { userId } of due) {
		// Claim the run: a second worker finds lastRunAt fresh and moves on.
		const claimed = await db
			.update(tables.autopilotSettings)
			.set({ lastRunAt: now })
			.where(
				and(
					eq(tables.autopilotSettings.userId, userId),
					or(
						isNull(tables.autopilotSettings.lastRunAt),
						lte(tables.autopilotSettings.lastRunAt, new Date(now.getTime() - MIN_INTERVAL_MS)),
					),
				),
			)
			.returning({ userId: tables.autopilotSettings.userId });
		if (claimed.length === 0) continue;
		try {
			const result = await runAutopilotForUser(userId, now, deps);
			if (result.status === "ran") {
				total.users++;
				total.prepared += result.prepared;
				total.needsInput += result.needsInput;
			}
		} catch {
			// One person's failure must not stop the others; their next run is ten minutes away.
		}
	}
	return total;
}
