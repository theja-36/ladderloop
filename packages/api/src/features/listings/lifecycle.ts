import type { NormalizedListing } from "@reactive-resume/schema/listings";

/**
 * Pure planning for one board read (docs/product-v2/architecture.md section 4). The database layer applies the plan;
 * nothing here touches I/O, so the rules that must never be wrong (what may close a listing) are tested directly.
 */

export const CLOSE_AFTER_MISSING_POLLS = 3;
/** A feed this much smaller than what is open is treated as a broken read, not as hundreds of closures. */
export const SUSPICIOUS_DROP_MIN_OPEN = 5;

export type ExistingListing = {
	id: string;
	externalId: string;
	contentHash: string;
	status: "open" | "closed";
	missingPolls: number;
};

export type IncomingListing = { listing: NormalizedListing; contentHash: string };

export type UpsertPlan = {
	inserts: IncomingListing[];
	/** Seen again. `changed` when content differs; `reopened` when it had been closed. */
	seen: { id: string; incoming: IncomingListing; changed: boolean; reopened: boolean }[];
	/** Only when the read was complete: absent listings count a missed poll, and close at the limit. */
	missed: { id: string; missingPolls: number; close: boolean }[];
	/** Why a read was not trusted to close anything. */
	untrusted: "partial" | "suspicious-drop" | null;
};

export function planUpsert(existing: ExistingListing[], incoming: IncomingListing[], complete: boolean): UpsertPlan {
	const byExternal = new Map(existing.map((row) => [row.externalId, row]));
	const seenExternal = new Set<string>();
	const inserts: IncomingListing[] = [];
	const seen: UpsertPlan["seen"] = [];
	for (const entry of incoming) {
		if (seenExternal.has(entry.listing.externalId)) continue;
		seenExternal.add(entry.listing.externalId);
		const row = byExternal.get(entry.listing.externalId);
		if (!row) inserts.push(entry);
		else
			seen.push({
				id: row.id,
				incoming: entry,
				changed: row.contentHash !== entry.contentHash,
				reopened: row.status === "closed",
			});
	}
	const open = existing.filter((row) => row.status === "open");
	const absent = open.filter((row) => !seenExternal.has(row.externalId));
	const suspicious = absent.length > 0 && open.length >= SUSPICIOUS_DROP_MIN_OPEN && incoming.length === 0;
	const trusted = complete && !suspicious;
	const missed = trusted
		? absent.map((row) => ({
				id: row.id,
				missingPolls: row.missingPolls + 1,
				close: row.missingPolls + 1 >= CLOSE_AFTER_MISSING_POLLS,
			}))
		: [];
	return { inserts, seen, missed, untrusted: !complete ? "partial" : suspicious ? "suspicious-drop" : null };
}

// ---- Polling schedule ----

export const MAX_BACKOFF_SECONDS = 24 * 3600;
export const BLOCK_AFTER_FAILURES = 5;

/** Seconds to wait after the nth consecutive failure (n >= 1): a quarter-interval doubling, capped; Retry-After wins if longer. */
export function backoffSeconds(failures: number, intervalSeconds: number, retryAfterSeconds?: number | null): number {
	const exponential = Math.min((intervalSeconds / 4) * 2 ** Math.max(0, failures - 1), MAX_BACKOFF_SECONDS);
	const asked = retryAfterSeconds && retryAfterSeconds > 0 ? Math.min(retryAfterSeconds, MAX_BACKOFF_SECONDS) : 0;
	return Math.max(exponential, asked);
}

/** Interval with ±10 % jitter so boards added together do not poll in the same second. `random` is 0..1. */
export function jitteredInterval(intervalSeconds: number, random: number): number {
	return Math.round(intervalSeconds * (0.9 + 0.2 * Math.min(1, Math.max(0, random))));
}

export function parseRetryAfter(value: string | null | undefined, now: Date): number | null {
	if (!value) return null;
	const seconds = Number(value);
	if (Number.isFinite(seconds) && seconds >= 0) return Math.floor(seconds);
	const date = Date.parse(value);
	return Number.isFinite(date) ? Math.max(0, Math.ceil((date - now.getTime()) / 1000)) : null;
}

export type SourceOutcome = { kind: "ok"; partial: boolean } | { kind: "error"; retryAfterSeconds?: number | null };

export type SourceState = { consecutiveFailures: number; pollIntervalSeconds: number };

/** The state a source moves to after a poll. A source that keeps failing becomes `blocked` and stops polling. */
export function nextSourceState(state: SourceState, outcome: SourceOutcome, now: Date, random: number) {
	if (outcome.kind === "ok") {
		return {
			lastStatus: outcome.partial ? ("partial" as const) : ("ok" as const),
			consecutiveFailures: 0,
			backoffUntil: null,
			nextPollAt: new Date(now.getTime() + jitteredInterval(state.pollIntervalSeconds, random) * 1000),
		};
	}
	const failures = state.consecutiveFailures + 1;
	const wait = backoffSeconds(failures, state.pollIntervalSeconds, outcome.retryAfterSeconds);
	const blocked = failures >= BLOCK_AFTER_FAILURES;
	return {
		lastStatus: blocked ? ("blocked" as const) : ("error" as const),
		consecutiveFailures: failures,
		backoffUntil: new Date(now.getTime() + wait * 1000),
		nextPollAt: blocked ? null : new Date(now.getTime() + wait * 1000),
	};
}
