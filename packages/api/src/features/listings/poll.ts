import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { and, asc, eq, isNull, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { canFetchFrom } from "@reactive-resume/schema/job-sources";
import { normalizedListingSchema } from "@reactive-resume/schema/listings";
import { getNetworkAdapter, type NetworkAdapterId } from "./adapters";
import { createHostGate, realSleep, requestPolicyFor, type Sleep } from "./budget";
import { withDetails, type StoredDetail } from "./details";
import { nextSourceState, parseRetryAfter } from "./lifecycle";
import { assessRead, type QuarantineReason } from "./quality";
import { applyBoardRead, closeListings, touchSource } from "./store";
import { activeApprovals, activeTerms } from "./stored-approvals";
import { parseXml, XmlError } from "./xml";

/** One poll tick reads at most this many boards. Shared across users, so cost does not grow with user count. */
const PER_TICK = 3;
const LEASE_SECONDS = 300;
const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
export const BOARD_TOKEN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/;

type Deps = {
	now?: Date;
	fetchImpl?: typeof fetch;
	random?: () => number;
	sleep?: Sleep;
	clockMs?: () => number;
	/** An operator's "read now": this board only, whether or not it is due. Every other gate still applies. */
	onlySourceId?: string;
};

export class SourceFetchError extends Error {
	constructor(
		message: string,
		readonly retryAfterSeconds: number | null = null,
		readonly httpStatus: number | null = null,
		/** A short code for the operator's run history. Never vendor text: a response can echo what was sent. */
		readonly code: string | null = null,
	) {
		super(message);
	}
}

export type BoardFetch =
	| { kind: "not-modified"; status: 304; bytes: 0 }
	/** `json` is the parsed body: a JSON value, or an element tree for an XML feed. */
	| { kind: "ok"; json: unknown; status: number; bytes: number; etag: string | null; lastModified: string | null };

/**
 * One HTTP request, bounded in time and size, never following redirects, and sending nothing that identifies a user.
 * Sends the validators from the last full read, so an unchanged feed answers 304 where the vendor supports it. A vendor
 * that ignores them just sends the full body, which is read as before.
 */
export async function fetchBoard(
	url: string,
	fetchImpl: typeof fetch,
	now: Date,
	extraHeaders: Record<string, string> = {},
	validators: { etag?: string | null; lastModified?: string | null } = {},
	format: "json" | "xml" = "json",
	body?: unknown,
): Promise<BoardFetch> {
	const conditional: Record<string, string> = {};
	if (validators.etag) conditional["if-none-match"] = validators.etag;
	else if (validators.lastModified) conditional["if-modified-since"] = validators.lastModified;
	const response = await fetchImpl(url, {
		method: body === undefined ? "GET" : "POST",
		redirect: "error",
		signal: AbortSignal.timeout(TIMEOUT_MS),
		headers: {
			accept: format === "xml" ? "application/xml, text/xml" : "application/json",
			"user-agent": "lol-job-discovery/1.0",
			// A POST search is not a cacheable read, so no validators go with it.
			...(body === undefined ? conditional : { "content-type": "application/json" }),
			...extraHeaders,
		},
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
	});
	if (response.status === 304) return { kind: "not-modified", status: 304, bytes: 0 };
	if (response.status === 429 || response.status === 503)
		throw new SourceFetchError(
			`HTTP ${response.status}`,
			parseRetryAfter(response.headers.get("retry-after"), now),
			response.status,
			response.status === 429 ? "rate-limited" : "unavailable",
		);
	if (!response.ok)
		throw new SourceFetchError(`HTTP ${response.status}`, null, response.status, `http-${response.status}`);
	const declared = Number(response.headers.get("content-length"));
	if (Number.isFinite(declared) && declared > MAX_BYTES)
		throw new SourceFetchError("Response too large", null, response.status, "too-large");
	const text = await response.text();
	if (text.length > MAX_BYTES) throw new SourceFetchError("Response too large", null, response.status, "too-large");
	let json: unknown;
	try {
		json = format === "xml" ? parseXml(text) : (JSON.parse(text) as unknown);
	} catch (error) {
		if (format === "xml" && error instanceof XmlError)
			throw new SourceFetchError("Response was not XML", null, response.status, "not-xml");
		if (format === "xml") throw error;
		throw new SourceFetchError("Response was not JSON", null, response.status, "not-json");
	}
	return {
		kind: "ok",
		json,
		status: response.status,
		bytes: text.length,
		etag: response.headers.get("etag"),
		lastModified: response.headers.get("last-modified"),
	};
}

/** Kept for callers that only want the parsed body. */
export async function fetchBoardJson(url: string, fetchImpl: typeof fetch, now: Date): Promise<unknown> {
	const result = await fetchBoard(url, fetchImpl, now);
	if (result.kind !== "ok") throw new SourceFetchError("Unexpected 304", null, 304);
	return result.json;
}

export type PollOutcome =
	| {
			sourceId: string;
			status: "skipped";
			reason:
				| "not-approved"
				| "no-adapter"
				| "operator-off"
				| "unknown-source"
				| "invalid-board"
				| "not-configured"
				| "host-budget";
	  }
	| { sourceId: string; status: "unchanged" }
	| { sourceId: string; status: "quarantined"; reason: QuarantineReason; failures: number; blocked: boolean }
	| { sourceId: string; status: "ok" | "partial"; inserted: number; closed: number }
	| { sourceId: string; status: "error"; failures: number; blocked: boolean };

type RunData = {
	outcome: "ok" | "partial" | "unchanged" | "quarantined" | "error";
	reason: string | null;
	httpStatus?: number | null;
	bytes?: number | null;
	entries?: number | null;
	parsed?: number | null;
	inserted?: number;
	updated?: number;
	closed?: number;
};
const RUN_HISTORY = 50;

/** Keeps the last few runs per source: enough to measure cost and throughput and explain a failure, not an unbounded log. */
async function recordRun(sourceId: string, startedAt: Date, durationMs: number, data: RunData) {
	await db.insert(tables.jobSourceRun).values({
		sourceId,
		startedAt,
		durationMs: Math.max(0, Math.round(durationMs)),
		outcome: data.outcome,
		reason: data.reason,
		httpStatus: data.httpStatus ?? null,
		bytes: data.bytes ?? null,
		entries: data.entries ?? null,
		parsed: data.parsed ?? null,
		inserted: data.inserted ?? 0,
		updated: data.updated ?? 0,
		closed: data.closed ?? 0,
	});
	await db.execute(sql`delete from job_source_run where source_id = ${sourceId} and id not in (
		select id from job_source_run where source_id = ${sourceId} order by started_at desc limit ${RUN_HISTORY})`);
}

/** Claims boards that are due, not paused, not backing off and not blocked. The lease keeps two workers off one board. */
async function claimDue(now: Date, limit: number, onlySourceId?: string) {
	const due = await db
		.select()
		.from(tables.jobSource)
		.where(
			and(
				ne(tables.jobSource.adapter, "sample"),
				isNull(tables.jobSource.pausedAt),
				ne(tables.jobSource.lastStatus, "blocked"),
				// "Read now" skips the schedule, never a vendor's back-off, a block, a pause or another worker's lease.
				onlySourceId
					? eq(tables.jobSource.id, onlySourceId)
					: or(isNull(tables.jobSource.nextPollAt), lte(tables.jobSource.nextPollAt, now)),
				or(isNull(tables.jobSource.backoffUntil), lte(tables.jobSource.backoffUntil, now)),
				or(isNull(tables.jobSource.leaseUntil), lte(tables.jobSource.leaseUntil, now)),
			),
		)
		.orderBy(asc(tables.jobSource.nextPollAt))
		.limit(limit);
	const claimed: (typeof due)[number][] = [];
	for (const source of due) {
		const [row] = await db
			.update(tables.jobSource)
			.set({ leaseUntil: new Date(now.getTime() + LEASE_SECONDS * 1000) })
			.where(
				and(
					eq(tables.jobSource.id, source.id),
					or(isNull(tables.jobSource.leaseUntil), lte(tables.jobSource.leaseUntil, now)),
				),
			)
			.returning();
		if (row) claimed.push(row);
	}
	return claimed;
}

/**
 * One bounded tick of source polling. A source runs only when the registry says it is permitted, an adapter exists, and
 * the operator switch is on (`canFetchFrom`, docs/decisions.md D-020). With no permitted source this reads nothing.
 */
export async function pollDueSources(deps: Deps = {}): Promise<PollOutcome[]> {
	const now = deps.now ?? new Date();
	const fetchImpl = deps.fetchImpl ?? fetch;
	const random = deps.random ?? Math.random;
	const outcomes: PollOutcome[] = [];
	const clockMs = deps.clockMs ?? Date.now;
	const hostGate = createHostGate(clockMs, deps.sleep ?? realSleep);
	const claimed = await claimDue(now, deps.onlySourceId ? 1 : PER_TICK, deps.onlySourceId);
	// Operator approvals recorded in the admin screen (D-087), read once per tick.
	const approvals = claimed.length ? await activeApprovals() : new Map();
	const terms = claimed.length ? await activeTerms() : new Map();
	for (const source of claimed) {
		const adapter = getNetworkAdapter(source.adapter);
		const release = (patch: Partial<typeof tables.jobSource.$inferInsert> = {}) =>
			db
				.update(tables.jobSource)
				.set({ leaseUntil: null, ...patch })
				.where(eq(tables.jobSource.id, source.id));
		if (!adapter) {
			await release({ nextPollAt: new Date(now.getTime() + source.pollIntervalSeconds * 1000) });
			outcomes.push({ sourceId: source.id, status: "skipped", reason: "unknown-source" });
			continue;
		}
		const decision = canFetchFrom(
			adapter.registryId,
			env.FLAG_ENABLE_JOB_SOURCE_FETCH,
			approvals.get(adapter.registryId) ?? null,
			terms.get(adapter.registryId) ?? null,
		);
		if (!decision.allowed) {
			// Nothing was fetched and nothing failed: check again after one interval, so a later approval is picked up.
			await release({ nextPollAt: new Date(now.getTime() + source.pollIntervalSeconds * 1000) });
			outcomes.push({ sourceId: source.id, status: "skipped", reason: decision.reason });
			continue;
		}
		if (
			!source.boardToken ||
			!BOARD_TOKEN.test(source.boardToken) ||
			(adapter.validBoard && !adapter.validBoard(source.boardToken))
		) {
			await release({ pausedAt: now });
			outcomes.push({ sourceId: source.id, status: "skipped", reason: "invalid-board" });
			continue;
		}
		let headers: Record<string, string> = {};
		if (adapter.requestHeaders) {
			const built = adapter.requestHeaders({
				usajobsApiKey: env.USAJOBS_API_KEY,
				usajobsContactEmail: env.USAJOBS_CONTACT_EMAIL,
				reedApiKey: env.REED_API_KEY,
				apprenticeshipsApiKey: env.APPRENTICESHIPS_API_KEY,
				navToken: env.NAV_API_TOKEN,
			});
			if (!built) {
				// Credentials the source requires are not set: nothing is fetched and nothing has failed.
				await release({ nextPollAt: new Date(now.getTime() + source.pollIntervalSeconds * 1000) });
				outcomes.push({ sourceId: source.id, status: "skipped", reason: "not-configured" });
				continue;
			}
			headers = built;
		}
		let url = adapter.boardUrl({ token: source.boardToken });
		if (adapter.credentialQuery) {
			const query = adapter.credentialQuery({ adzunaAppId: env.ADZUNA_APP_ID, adzunaAppKey: env.ADZUNA_APP_KEY });
			if (!query) {
				await release({ nextPollAt: new Date(now.getTime() + source.pollIntervalSeconds * 1000) });
				outcomes.push({ sourceId: source.id, status: "skipped", reason: "not-configured" });
				continue;
			}
			// The keys travel in the query, as the API requires; the URL is never stored or logged.
			const withKeys = new URL(url);
			for (const [name, value] of Object.entries(query)) withKeys.searchParams.set(name, value);
			url = withKeys.toString();
		}
		if (adapter.credentialUrl) {
			const keyed = adapter.credentialUrl(url, { joobleApiKeys: env.JOOBLE_API_KEYS });
			if (!keyed) {
				await release({ nextPollAt: new Date(now.getTime() + source.pollIntervalSeconds * 1000) });
				outcomes.push({ sourceId: source.id, status: "skipped", reason: "not-configured" });
				continue;
			}
			// The key is part of the path, as Jooble requires; the URL is never stored or logged.
			url = keyed;
		}
		// Courtesy limits per host. Over budget: nothing is fetched and nothing has failed; the board stays due for the next tick.
		if (!(await hostGate.acquire(new URL(url).host, requestPolicyFor(adapter.registryId)))) {
			await release();
			outcomes.push({ sourceId: source.id, status: "skipped", reason: "host-budget" });
			continue;
		}
		const startedMs = clockMs();
		const run = (data: RunData) => recordRun(source.id, now, clockMs() - startedMs, data);
		const failure = async (
			error: SourceFetchError | null,
			reason: QuarantineReason | null,
			data: Omit<RunData, "outcome" | "reason">,
			errorCode: string | null = null,
		) => {
			const next = nextSourceState(
				source,
				{ kind: "error", retryAfterSeconds: error?.retryAfterSeconds ?? null },
				now,
				random(),
			);
			// A quarantined read is a failure for backoff and for the circuit breaker, but is reported as what it is.
			const lastStatus = reason && next.lastStatus !== "blocked" ? "quarantined" : next.lastStatus;
			// The error text is not stored or logged: a vendor response can echo what was sent.
			await release({
				lastPolledAt: now,
				lastStatus,
				consecutiveFailures: next.consecutiveFailures,
				backoffUntil: next.backoffUntil,
				nextPollAt: next.nextPollAt,
			});
			await run({ ...data, outcome: reason ? "quarantined" : "error", reason: reason ?? errorCode });
			return { failures: next.consecutiveFailures, blocked: next.lastStatus === "blocked" };
		};
		const board = { token: source.boardToken, label: source.label };
		try {
			const result = await fetchBoard(
				url,
				fetchImpl,
				now,
				adapter.windowHeaders ? { ...headers, ...adapter.windowHeaders(now) } : headers,
				adapter.windowHeaders ? {} : { etag: source.etag, lastModified: source.lastModified },
				adapter.format ?? "json",
				adapter.requestBody?.(board),
			);
			if (result.kind === "not-modified") {
				await db.transaction((tx) => touchSource(tx, source.id, now));
				const next = nextSourceState(source, { kind: "ok", partial: false }, now, random());
				await release({
					lastPolledAt: now,
					lastStatus: next.lastStatus,
					consecutiveFailures: next.consecutiveFailures,
					backoffUntil: next.backoffUntil,
					nextPollAt: next.nextPollAt,
				});
				await run({ outcome: "unchanged", reason: null, httpStatus: 304, bytes: 0 });
				outcomes.push({ sourceId: source.id, status: "unchanged" });
				continue;
			}
			let listings: NormalizedListing[] = [];
			for (const candidate of adapter.normalize(result.json, board)) {
				const parsed = normalizedListingSchema.safeParse(candidate);
				if (parsed.success) listings.push(parsed.data);
			}
			const entries = adapter.countEntries(result.json, board);
			const verdict = assessRead({ entries, parsed: listings.length });
			if (!verdict.ok) {
				const outcome = await failure(null, verdict.reason, {
					httpStatus: result.status,
					bytes: result.bytes,
					entries,
					parsed: listings.length,
				});
				outcomes.push({ sourceId: source.id, status: "quarantined", reason: verdict.reason, ...outcome });
				continue;
			}
			let complete = adapter.isComplete ? adapter.isComplete(result.json) : true;
			// Some new postings still wait for their detail call; reported as a partial read.
			let deferred = false;
			if (adapter.details) {
				// Sources whose list omits the job text: stored listings keep theirs, new ones get one detail call each.
				const stored = new Map<string, StoredDetail>(
					(
						await db
							.select({
								externalId: tables.jobListing.externalId,
								description: tables.jobListing.description,
								listingUrl: tables.jobListing.listingUrl,
								applyUrl: tables.jobListing.applyUrl,
								sponsorship: tables.jobListing.sponsorship,
								postedAt: tables.jobListing.postedAt,
								expiresAt: tables.jobListing.expiresAt,
								employmentType: tables.jobListing.employmentType,
								deadline: tables.jobListing.deadline,
							})
							.from(tables.jobListing)
							.where(eq(tables.jobListing.sourceId, source.id))
					).map(({ externalId, postedAt, expiresAt, employmentType, ...detail }) => [
						externalId,
						{
							...detail,
							postedAt: postedAt?.toISOString() ?? null,
							expiresAt: expiresAt?.toISOString() ?? null,
							employmentType: employmentType as NormalizedListing["employmentType"],
						},
					]),
				);
				const policy = requestPolicyFor(adapter.registryId);
				const detailed = await withDetails(listings, adapter, board, stored, async (detailUrl) => {
					if (!(await hostGate.acquire(new URL(detailUrl).host, policy))) return null;
					const detail = await fetchBoard(detailUrl, fetchImpl, now, headers);
					return detail.kind === "ok" ? detail.json : null;
				});
				listings = detailed.listings.flatMap((listing) => {
					const parsed = normalizedListingSchema.safeParse(listing);
					return parsed.success ? [parsed.data] : [];
				});
				deferred = !detailed.complete || listings.length !== detailed.listings.length;
				complete = complete && !deferred;
			}
			// A change log is never complete: absence means nothing there, so only what it marks inactive is closed. Its read
			// is still a whole read unless postings were deferred.
			const changeLog = Boolean(adapter.windowHeaders);
			if (changeLog) complete = false;
			const closedIds = adapter.closedIds?.(result.json, board) ?? [];
			const applied = await db.transaction(async (tx) => {
				const read = await applyBoardRead(tx, source, listings, complete, now);
				return { ...read, closed: read.closed + (await closeListings(tx, source.id, closedIds, now)) };
			});
			const untrusted = changeLog ? (deferred ? ("partial" as const) : null) : applied.untrusted;
			const partial = untrusted !== null;
			const next = nextSourceState(source, { kind: "ok", partial }, now, random());
			await release({
				lastPolledAt: now,
				lastStatus: next.lastStatus,
				consecutiveFailures: next.consecutiveFailures,
				backoffUntil: next.backoffUntil,
				nextPollAt: next.nextPollAt,
				// Validators are kept only for a read that was trusted, so a quarantined body is never "unchanged" later.
				etag: partial ? null : result.etag,
				lastModified: partial ? null : result.lastModified,
			});
			await run({
				outcome: partial ? "partial" : "ok",
				reason: untrusted,
				httpStatus: result.status,
				bytes: result.bytes,
				entries,
				parsed: listings.length,
				inserted: applied.inserted,
				updated: applied.updated,
				closed: applied.closed,
			});
			outcomes.push({
				sourceId: source.id,
				status: partial ? "partial" : "ok",
				inserted: applied.inserted,
				closed: applied.closed,
			});
		} catch (error) {
			const known = error instanceof SourceFetchError ? error : null;
			// Why it failed, as a short code: what the vendor said, a timeout, or a network failure. Never the error text.
			const timedOut = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
			const code = known ? (known.code ?? "fetch-error") : timedOut ? "timeout" : "network-error";
			const outcome = await failure(known, null, { httpStatus: known?.httpStatus ?? null }, code);
			outcomes.push({ sourceId: source.id, status: "error", ...outcome });
		}
	}
	return outcomes;
}

/**
 * Operator action: resume a source the poller stopped (after fixing the cause) or one that was paused. It leaves the
 * lease alone: if a read that began before the pause is still running, resuming must not let a second worker start
 * another read of the same board. A lease that is no longer held expires on its own.
 */
export async function resumeSource(sourceId: string, now = new Date()) {
	await db
		.update(tables.jobSource)
		.set({
			pausedAt: null,
			lastStatus: "never",
			consecutiveFailures: 0,
			backoffUntil: null,
			nextPollAt: now,
		})
		.where(and(eq(tables.jobSource.id, sourceId), ne(tables.jobSource.adapter, "sample")));
}

/**
 * Operator action: stop scheduling reads of a source. This affects future reads only. A read already in flight is not
 * cancelled: it finishes, its listings are stored and its result recorded, and the pause then stays in force because
 * finishing a read never clears it.
 */
export async function pauseSource(sourceId: string, now = new Date()) {
	await db
		.update(tables.jobSource)
		.set({ pausedAt: now })
		.where(and(eq(tables.jobSource.id, sourceId), ne(tables.jobSource.adapter, "sample")));
}

export async function registerBoard(adapter: NetworkAdapterId, token: string, label: string, intervalSeconds = 21_600) {
	if (!BOARD_TOKEN.test(token)) throw new Error("Board token must be letters, numbers, dot, dash or underscore.");
	const [row] = await db
		.insert(tables.jobSource)
		.values({
			adapter,
			boardToken: token,
			label: label.slice(0, 120),
			// The registry entry the adapter answers to (JobTech's is `jobtech-sweden`), so approval and attribution match.
			registryId: getNetworkAdapter(adapter)?.registryId ?? adapter,
			pollIntervalSeconds: Math.max(900, intervalSeconds),
			nextPollAt: new Date(),
		})
		.onConflictDoNothing()
		.returning();
	return row ?? null;
}

export const dueCount = async (now = new Date()) =>
	(
		await db
			.select({ count: sql<number>`count(*)::integer` })
			.from(tables.jobSource)
			.where(
				and(
					ne(tables.jobSource.adapter, "sample"),
					isNull(tables.jobSource.pausedAt),
					lte(tables.jobSource.nextPollAt, now),
				),
			)
	)[0]?.count ?? 0;
