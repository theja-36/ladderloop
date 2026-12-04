import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";

const fixture = vi.hoisted(() => ({
	db: undefined as ReturnType<typeof drizzle> | undefined,
	allowed: false,
	usajobsKey: undefined as string | undefined,
	usajobsEmail: undefined as string | undefined,
}));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));
vi.mock("@reactive-resume/env/server", () => ({
	env: {
		APP_URL: "http://localhost:3000",
		AUTH_SECRET: "isolated-poll-secret-at-least-32-characters-long",
		DATABASE_URL: "unused",
		FLAG_ENABLE_SAMPLE_LISTINGS: false,
		FLAG_ENABLE_JOB_SOURCE_FETCH: true,
		get USAJOBS_API_KEY() {
			return fixture.usajobsKey;
		},
		get USAJOBS_CONTACT_EMAIL() {
			return fixture.usajobsEmail;
		},
		NAV_API_TOKEN: "synthetic-nav-token",
	},
}));
// The registry approves nothing for real (D-020). This test needs a source that is allowed to be read so the worker's
// pause behaviour can be exercised, so it substitutes the gate and the gate alone. No registry entry is changed.
vi.mock("@reactive-resume/schema/job-sources", async (importOriginal) => {
	const original = await importOriginal<typeof import("@reactive-resume/schema/job-sources")>();
	return {
		...original,
		canFetchFrom: (id: string, operatorOn: boolean, stored?: Parameters<typeof original.canFetchFrom>[2]) =>
			fixture.allowed ? { allowed: true as const } : original.canFetchFrom(id, operatorOn, stored),
	};
});

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL ?? process.env.COVER_LETTER_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("Scheduled source polling: gates, pause, resume and in-flight reads", () => {
	let pool: Pool;
	let admin: Pool;
	let poll: typeof import("./poll");
	let greenhouseJson: unknown;
	const namespace = `poll_${randomUUID().replaceAll("-", "")}`;
	const now = new Date("2026-11-19T09:00:00Z");
	const getDb = () => {
		if (!fixture.db) throw new Error("Fixture unavailable");
		return fixture.db;
	};
	const respond = () =>
		new Response(JSON.stringify(greenhouseJson), { status: 200, headers: { "content-type": "application/json" } });
	const source = async (overrides: Partial<typeof tables.jobSource.$inferInsert> = {}) => {
		const [row] = await getDb()
			.insert(tables.jobSource)
			.values({
				adapter: "greenhouse",
				boardToken: "fixtureco",
				label: "Fixture board",
				registryId: "greenhouse",
				nextPollAt: new Date(now.getTime() - 1000),
				...overrides,
			})
			.returning();
		if (!row) throw new Error("source");
		return row;
	};
	const row = async (id: string) => (await pool.query("SELECT * FROM job_source WHERE id = $1", [id])).rows[0];
	const listingCount = async () => (await pool.query("SELECT count(*)::int AS n FROM job_listing")).rows[0].n as number;

	beforeAll(async () => {
		// The adapter fixture deliberately includes malformed entries. A real healthy feed does not, and a feed where most
		// entries fail to parse is quarantined, so the polling tests use only the well-formed postings.
		const raw = JSON.parse(await readFile(new URL("./adapters/fixtures/greenhouse.json", import.meta.url), "utf8")) as {
			jobs: ({ title?: string; absolute_url?: string } | null)[];
		};
		greenhouseJson = { ...raw, jobs: raw.jobs.filter((job) => job?.title && job.absolute_url) };
		admin = new Pool({ connectionString: databaseUrl });
		await admin.query(`CREATE SCHEMA ${namespace}`);
		pool = new Pool({
			connectionString: databaseUrl,
			max: 6,
			application_name: namespace,
			options: `-c search_path=${namespace}`,
		});
		fixture.db = drizzle({ client: pool });
		const migrations = new URL("../../../../../migrations/", import.meta.url);
		for (const name of (await readdir(migrations)).filter((entry) => /^\d+_/.test(entry)).sort())
			await pool.query(
				(await readFile(new URL(`${name}/migration.sql`, migrations), "utf8")).replaceAll('"public".', ""),
			);
		poll = await import("./poll");
	}, 60_000);
	afterAll(async () => {
		await pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${namespace} CASCADE`);
		await admin?.end();
	});
	beforeEach(async () => {
		fixture.allowed = false;
		fixture.usajobsKey = undefined;
		fixture.usajobsEmail = undefined;
		await getDb().delete(tables.jobListing);
		await getDb().delete(tables.jobSource);
	});

	it("reads nothing while the registry has not approved the source, however due it is", async () => {
		await source();
		const fetchImpl = vi.fn(async () => respond());
		const outcomes = await poll.pollDueSources({ now, fetchImpl });
		expect(fetchImpl).not.toHaveBeenCalled();
		expect(outcomes[0]).toMatchObject({ status: "skipped", reason: "not-approved" });
		expect(await listingCount()).toBe(0);
	});

	describe("USAJOBS (a fixture, never the live API)", () => {
		const usajobsSource = (boardToken = "student") =>
			source({ adapter: "usajobs", registryId: "usajobs", boardToken, label: "USAJOBS (fixture)" });
		const usajobsResponse = async (
			patch?: (json: { SearchResult: { SearchResultCountAll: number; SearchResultItems: unknown[] } }) => void,
		) => {
			const json = JSON.parse(await readFile(new URL("./adapters/fixtures/usajobs.json", import.meta.url), "utf8"));
			// The adapter fixture keeps malformed entries on purpose; a healthy feed (and the yield check) would not.
			json.SearchResult.SearchResultItems = json.SearchResult.SearchResultItems.slice(0, 2);
			json.SearchResult.SearchResultCountAll = 2;
			patch?.(json);
			return new Response(JSON.stringify(json), { status: 200 });
		};

		it("reads nothing while the registry entry is unreviewed, even with credentials set", async () => {
			fixture.usajobsKey = "fixture-key";
			fixture.usajobsEmail = "ops@example.test";
			await usajobsSource();
			const fetchImpl = vi.fn(async () => usajobsResponse());
			const outcomes = await poll.pollDueSources({ now, fetchImpl });
			expect(fetchImpl).not.toHaveBeenCalled();
			expect(outcomes[0]).toMatchObject({ status: "skipped", reason: "not-approved" });
		});

		it("reads nothing when approved but the operator's credentials are not set, and does not count a failure", async () => {
			const created = await usajobsSource();
			fixture.allowed = true;
			const fetchImpl = vi.fn(async () => usajobsResponse());
			const outcomes = await poll.pollDueSources({ now, fetchImpl });
			expect(fetchImpl).not.toHaveBeenCalled();
			expect(outcomes[0]).toMatchObject({ status: "skipped", reason: "not-configured" });
			expect((await row(created.id)).consecutive_failures).toBe(0);
		});

		it("pauses a source whose query name is not one the adapter knows, without fetching", async () => {
			fixture.allowed = true;
			fixture.usajobsKey = "fixture-key";
			fixture.usajobsEmail = "ops@example.test";
			const created = await usajobsSource("not-a-query");
			const fetchImpl = vi.fn(async () => usajobsResponse());
			const outcomes = await poll.pollDueSources({ now, fetchImpl });
			expect(fetchImpl).not.toHaveBeenCalled();
			expect(outcomes[0]).toMatchObject({ status: "skipped", reason: "invalid-board" });
			expect((await row(created.id)).paused_at).not.toBeNull();
		});

		it("sends the key and contact address only as headers to the documented URL and stores what it parsed", async () => {
			fixture.allowed = true;
			fixture.usajobsKey = "fixture-key";
			fixture.usajobsEmail = "ops@example.test";
			await usajobsSource();
			const fetchImpl = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => usajobsResponse());
			const outcomes = await poll.pollDueSources({ now, fetchImpl });
			expect(fetchImpl).toHaveBeenCalledTimes(1);
			const [url, init] = fetchImpl.mock.calls[0] ?? [];
			expect(String(url)).toBe("https://data.usajobs.gov/api/search?HiringPath=student&ResultsPerPage=500&Page=1");
			expect(init?.headers).toMatchObject({ "user-agent": "ops@example.test", "authorization-key": "fixture-key" });
			expect(outcomes[0]).toMatchObject({ status: "ok", inserted: 2 });
			expect(await listingCount()).toBe(2);
		});

		it("never closes listings after an incomplete read (more results than one page returned)", async () => {
			fixture.allowed = true;
			fixture.usajobsKey = "fixture-key";
			fixture.usajobsEmail = "ops@example.test";
			await usajobsSource();
			await poll.pollDueSources({ now, fetchImpl: vi.fn(async () => usajobsResponse()) });
			const later = new Date(now.getTime() + 30 * 24 * 3600 * 1000);
			for (let index = 0; index < 4; index++) {
				const at = new Date(later.getTime() + index * 24 * 3600 * 1000);
				await pool.query("UPDATE job_source SET next_poll_at = $1, backoff_until = NULL, lease_until = NULL", [
					new Date(at.getTime() - 1),
				]);
				await poll.pollDueSources({
					now: at,
					fetchImpl: vi.fn(async () =>
						usajobsResponse((json) => {
							json.SearchResult.SearchResultCountAll = 900;
							json.SearchResult.SearchResultItems = [];
						}),
					),
				});
			}
			const closed = (await pool.query("SELECT count(*)::int AS n FROM job_listing WHERE status = 'closed'")).rows[0].n;
			expect(closed).toBe(0);
		});
	});

	describe("hardened reads: quarantine, conditional requests, host budget, run history", () => {
		const sleep = async () => {};
		const json = (body: unknown, headers: Record<string, string> = {}) =>
			new Response(JSON.stringify(body), { status: 200, headers });
		const later = (days: number) => new Date(now.getTime() + days * 24 * 3600 * 1000);
		const dueAgain = (at: Date) =>
			pool.query("UPDATE job_source SET next_poll_at = $1, backoff_until = NULL, lease_until = NULL", [
				new Date(at.getTime() - 1),
			]);
		const runs = async (id: string) =>
			(await pool.query("SELECT * FROM job_source_run WHERE source_id = $1 ORDER BY started_at", [id])).rows;

		it("records a run with entries, parsed count and duration for a trusted read", async () => {
			const created = await source();
			fixture.allowed = true;
			let ms = 0;
			await poll.pollDueSources({ now, fetchImpl: vi.fn(async () => respond()), sleep, clockMs: () => (ms += 40) });
			const [run] = await runs(created.id);
			expect(run).toMatchObject({ outcome: "ok", http_status: 200, entries: 4, parsed: 2, inserted: 2 });
			expect(run.duration_ms).toBeGreaterThan(0);
			expect(run.bytes).toBeGreaterThan(0);
		});

		it("quarantines a 200 whose shape changed: stores nothing and never closes listings, however many times it repeats", async () => {
			const created = await source();
			fixture.allowed = true;
			await poll.pollDueSources({ now, fetchImpl: vi.fn(async () => respond()), sleep });
			expect(await listingCount()).toBe(2);
			for (let day = 1; day <= 4; day++) {
				await dueAgain(later(day));
				const outcomes = await poll.pollDueSources({
					now: later(day),
					fetchImpl: vi.fn(async () => json({ error: "this board moved" })),
					sleep,
				});
				expect(outcomes[0]).toMatchObject({ status: "quarantined", reason: "unrecognised-shape" });
			}
			const after = await row(created.id);
			expect(after.last_status).toBe("quarantined");
			expect(after.consecutive_failures).toBe(4);
			const closed = (await pool.query("SELECT count(*)::int AS n FROM job_listing WHERE status = 'closed'")).rows[0].n;
			expect(closed).toBe(0);
			expect((await runs(created.id)).filter((entry) => entry.outcome === "quarantined")).toHaveLength(4);
		});

		it("quarantines a read where most entries no longer parse, and stores none of it", async () => {
			const created = await source();
			fixture.allowed = true;
			const broken = {
				jobs: Array.from({ length: 10 }, (_, index) =>
					index < 2
						? {
								id: index + 1,
								title: "Ok",
								absolute_url: "https://example.test/j",
								location: { name: "London, UK" },
								content: "",
							}
						: { id: index + 100 },
				),
			};
			const outcomes = await poll.pollDueSources({ now, fetchImpl: vi.fn(async () => json(broken)), sleep });
			expect(outcomes[0]).toMatchObject({ status: "quarantined", reason: "low-yield" });
			expect(await listingCount()).toBe(0);
			const [run] = await runs(created.id);
			expect(run).toMatchObject({ outcome: "quarantined", reason: "low-yield", entries: 10, parsed: 2 });
		});

		it("is blocked, not just quarantined, after the failure limit, and then stops polling", async () => {
			const created = await source();
			fixture.allowed = true;
			for (let day = 0; day < 5; day++) {
				await dueAgain(later(day));
				await poll.pollDueSources({ now: later(day), fetchImpl: vi.fn(async () => json({})), sleep });
			}
			expect((await row(created.id)).last_status).toBe("blocked");
			await dueAgain(later(6));
			const fetchImpl = vi.fn(async () => json({}));
			await poll.pollDueSources({ now: later(6), fetchImpl, sleep });
			expect(fetchImpl).not.toHaveBeenCalled();
		});

		it("sends the stored validators, treats 304 as unchanged, counts no missed poll and refreshes last checked", async () => {
			const created = await source();
			fixture.allowed = true;
			await poll.pollDueSources({
				now,
				fetchImpl: vi.fn(async () => json(greenhouseJson, { etag: '"abc"' })),
				sleep,
			});
			expect((await row(created.id)).etag).toBe('"abc"');
			await dueAgain(later(1));
			const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
				const headers = (init?.headers ?? {}) as Record<string, string>;
				expect(headers["if-none-match"]).toBe('"abc"');
				return new Response(null, { status: 304 });
			});
			const outcomes = await poll.pollDueSources({ now: later(1), fetchImpl, sleep });
			expect(outcomes[0]).toEqual({ sourceId: created.id, status: "unchanged" });
			const listing = (await pool.query("SELECT missing_polls, status, last_checked_at FROM job_listing LIMIT 1"))
				.rows[0];
			expect(listing.missing_polls).toBe(0);
			expect(listing.status).toBe("open");
			expect(new Date(listing.last_checked_at).getTime()).toBe(later(1).getTime());
			expect((await runs(created.id)).at(-1)).toMatchObject({ outcome: "unchanged", http_status: 304 });
			expect((await row(created.id)).consecutive_failures).toBe(0);
		});

		it("spends a host's budget per tick: the board over budget is left due, not failed", async () => {
			fixture.allowed = true;
			const first = await source({ boardToken: "alpha" });
			const second = await source({ boardToken: "beta" });
			const third = await source({ boardToken: "gamma" });
			const fetchImpl = vi.fn(async () => respond());
			const outcomes = await poll.pollDueSources({ now, fetchImpl, sleep });
			expect(fetchImpl).toHaveBeenCalledTimes(2);
			const skipped = outcomes.filter((outcome) => outcome.status === "skipped");
			expect(skipped).toHaveLength(1);
			expect(skipped[0]).toMatchObject({ reason: "host-budget" });
			const states = await Promise.all([first, second, third].map((entry) => row(entry.id)));
			const untouched = states.filter((state) => state.last_polled_at === null);
			expect(untouched).toHaveLength(1);
			expect(untouched[0].consecutive_failures).toBe(0);
			expect(untouched[0].lease_until).toBeNull();
		});

		const jobsOf = (body: unknown) => (body as { jobs: unknown[] }).jobs;
		const withOnlyFirstJob = () => ({ ...(greenhouseJson as object), jobs: jobsOf(greenhouseJson).slice(0, 1) });
		const statuses = async () =>
			(await pool.query("SELECT title, status, missing_polls FROM job_listing ORDER BY title")).rows as {
				title: string;
				status: string;
				missing_polls: number;
			}[];

		it("leaves every listing open after a failed read (5xx, then a timeout) and records why, without an immediate retry", async () => {
			const created = await source();
			fixture.allowed = true;
			await poll.pollDueSources({ now, fetchImpl: vi.fn(async () => respond()), sleep });
			expect(await statuses()).toHaveLength(2);
			for (const [day, failure] of [
				[1, () => new Response("down", { status: 503 })],
				[2, () => Promise.reject(new DOMException("timed out", "TimeoutError"))],
			] as const) {
				await dueAgain(later(day));
				const fetchImpl = vi.fn(async () => failure());
				await poll.pollDueSources({ now: later(day), fetchImpl, sleep, random: () => 0.5 });
				// The board is now backed off: a second tick in the same moment reads nothing.
				await poll.pollDueSources({ now: later(day), fetchImpl, sleep });
				expect(fetchImpl).toHaveBeenCalledTimes(1);
			}
			expect((await statuses()).every((listing) => listing.status === "open" && listing.missing_polls === 0)).toBe(
				true,
			);
			// The operator sees a short code for each failure: what the vendor answered, or a timeout. Never vendor text.
			const failed = (await runs(created.id)).slice(1);
			expect(failed.map((run) => [run.outcome, run.reason])).toEqual([
				["error", "unavailable"],
				["error", "timeout"],
			]);
		});

		it("closes a listing only after three complete reads without it, keeps the others open, and reopens it when it returns", async () => {
			const created = await source();
			fixture.allowed = true;
			await poll.pollDueSources({ now, fetchImpl: vi.fn(async () => respond()), sleep });
			for (const day of [1, 2]) {
				await dueAgain(later(day));
				await poll.pollDueSources({ now: later(day), fetchImpl: vi.fn(async () => json(withOnlyFirstJob())), sleep });
				expect((await statuses()).filter((listing) => listing.status === "closed")).toHaveLength(0);
			}
			await dueAgain(later(3));
			await poll.pollDueSources({ now: later(3), fetchImpl: vi.fn(async () => json(withOnlyFirstJob())), sleep });
			const afterThree = await statuses();
			expect(afterThree.filter((listing) => listing.status === "closed")).toHaveLength(1);
			expect(afterThree.filter((listing) => listing.status === "open")).toHaveLength(1);

			// The default listing query shows only open listings; the closed one is still stored, with its history.
			const visible = (await pool.query("SELECT count(*)::int AS n FROM job_listing WHERE status = 'open'")).rows[0].n;
			expect(visible).toBe(1);
			expect(await listingCount()).toBe(2);

			// It comes back: reopened, counter reset.
			await dueAgain(later(4));
			await poll.pollDueSources({ now: later(4), fetchImpl: vi.fn(async () => respond()), sleep });
			expect((await statuses()).every((listing) => listing.status === "open" && listing.missing_polls === 0)).toBe(
				true,
			);
			expect((await runs(created.id)).at(-1)).toMatchObject({ outcome: "ok" });
		});

		it("lets only one of two simultaneous ticks read a board", async () => {
			fixture.allowed = true;
			await source();
			let release: () => void = () => undefined;
			const gate = new Promise<void>((resolve) => {
				release = resolve;
			});
			const fetchImpl = vi.fn(async () => {
				await gate;
				return respond();
			});
			const first = poll.pollDueSources({ now, fetchImpl, sleep });
			const second = poll.pollDueSources({ now, fetchImpl, sleep });
			await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalled());
			release();
			const outcomes = (await Promise.all([first, second])).flat();
			expect(fetchImpl).toHaveBeenCalledTimes(1);
			expect(outcomes.filter((outcome) => outcome.status === "ok")).toHaveLength(1);
			expect(await listingCount()).toBe(2);
		});
	});

	it("reads one board now on an operator's request, whatever its schedule, and respects a pause and a back-off", async () => {
		const approvals = await import("./approvals");
		fixture.allowed = true;
		const created = await source({ nextPollAt: new Date(now.getTime() + 86_400_000) });
		const other = await source({
			boardToken: "otherco",
			label: "Other board",
			nextPollAt: new Date(now.getTime() - 1000),
		});
		const fetchImpl = vi.fn(async () => respond());
		const outcome = await approvals.readBoardNow(created.id, { now, fetchImpl, sleep: async () => {} });
		expect(outcome).toMatchObject({ sourceId: created.id, status: "ok" });
		// Only the board asked for was read, though another one was due.
		expect(fetchImpl).toHaveBeenCalledTimes(1);
		expect((await row(other.id)).last_polled_at).toBeNull();

		await getDb()
			.update(tables.jobSource)
			.set({ backoffUntil: new Date(now.getTime() + 60_000) })
			.where(eq(tables.jobSource.id, created.id));
		await expect(approvals.readBoardNow(created.id, { now, fetchImpl })).rejects.toMatchObject({ code: "CONFLICT" });
		await getDb()
			.update(tables.jobSource)
			.set({ backoffUntil: null, pausedAt: now })
			.where(eq(tables.jobSource.id, created.id));
		await expect(approvals.readBoardNow(created.id, { now, fetchImpl })).rejects.toMatchObject({ code: "CONFLICT" });
		await expect(approvals.readBoardNow("missing", { now, fetchImpl })).rejects.toMatchObject({ code: "NOT_FOUND" });
		expect(fetchImpl).toHaveBeenCalledTimes(1);

		// Without approval, reading now reads nothing and says why.
		fixture.allowed = false;
		await getDb().update(tables.jobSource).set({ pausedAt: null }).where(eq(tables.jobSource.id, created.id));
		expect(await approvals.readBoardNow(created.id, { now, fetchImpl })).toMatchObject({
			status: "skipped",
			reason: "not-approved",
		});
		expect(fetchImpl).toHaveBeenCalledTimes(1);
	});

	it("reads a source an operator approved in the admin screen, and stops once the approval is revoked", async () => {
		await getDb().insert(tables.user).values({
			id: "ops-poll",
			name: "Ops",
			email: "ops-poll@example.test",
			username: "ops-poll",
			displayUsername: "ops-poll",
			role: "admin",
		});
		const [approval] = await getDb()
			.insert(tables.jobSourceApproval)
			.values({
				registryId: "greenhouse",
				scope: "Fixture employer boards, shown with a link to apply",
				approvedBy: "ops-poll",
				approvedByName: "Ops",
			})
			.returning();
		await source();
		const fetchImpl = vi.fn(async () => respond());
		const outcomes = await poll.pollDueSources({ now, fetchImpl });
		expect(outcomes[0]).toMatchObject({ status: "ok" });
		expect(fetchImpl).toHaveBeenCalledTimes(1);

		await getDb()
			.update(tables.jobSourceApproval)
			.set({ revokedAt: now })
			.where(eq(tables.jobSourceApproval.id, approval?.id ?? ""));
		await getDb()
			.update(tables.jobSource)
			.set({ nextPollAt: new Date(now.getTime() - 1000) });
		const after = await poll.pollDueSources({ now, fetchImpl });
		expect(after[0]).toMatchObject({ status: "skipped", reason: "not-approved" });
		expect(fetchImpl).toHaveBeenCalledTimes(1);
		await getDb().delete(tables.jobSourceApproval);
		await getDb().delete(tables.user);
	});

	it("reads an allowed, due source once, stores its listings and schedules the next read", async () => {
		const created = await source();
		fixture.allowed = true;
		const fetchImpl = vi.fn(async () => respond());
		const outcomes = await poll.pollDueSources({ now, fetchImpl });
		expect(fetchImpl).toHaveBeenCalledTimes(1);
		expect(outcomes[0]).toMatchObject({ status: "ok" });
		expect(await listingCount()).toBeGreaterThan(0);
		const after = await row(created.id);
		expect(after.lease_until).toBeNull();
		expect(after.next_poll_at.getTime()).toBeGreaterThan(now.getTime());
		// Not due again until its interval passes.
		await poll.pollDueSources({ now, fetchImpl });
		expect(fetchImpl).toHaveBeenCalledTimes(1);
	});

	it("does not read a paused source, and reads it again straight after it is resumed", async () => {
		const created = await source();
		fixture.allowed = true;
		const fetchImpl = vi.fn(async () => respond());
		await poll.pauseSource(created.id, now);
		expect(await poll.pollDueSources({ now, fetchImpl })).toEqual([]);
		expect(fetchImpl).not.toHaveBeenCalled();
		expect(await poll.dueCount(now)).toBe(0);

		await poll.resumeSource(created.id, now);
		expect(await poll.pollDueSources({ now, fetchImpl })).toHaveLength(1);
		expect(fetchImpl).toHaveBeenCalledTimes(1);
		expect((await row(created.id)).paused_at).toBeNull();
	});

	it("never reads the sample source, and cannot pause it", async () => {
		const sample = await source({ adapter: "sample", registryId: "sample-listings", isSample: true });
		fixture.allowed = true;
		const fetchImpl = vi.fn(async () => respond());
		expect(await poll.pollDueSources({ now, fetchImpl })).toEqual([]);
		await poll.pauseSource(sample.id, now);
		expect((await row(sample.id)).paused_at).toBeNull();
	});

	it("lets a read that was already running finish and store its listings; the pause then stays in force", async () => {
		const created = await source();
		fixture.allowed = true;
		let release: () => void = () => undefined;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const fetchImpl = vi.fn(async () => {
			await gate;
			return respond();
		});
		const running = poll.pollDueSources({ now, fetchImpl });
		await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));

		await poll.pauseSource(created.id, now); // paused while the read is in flight
		expect((await row(created.id)).lease_until).not.toBeNull();
		release();
		const outcomes = await running;

		// Not cancelled: it completed, stored listings and recorded the result. Not undone: still paused afterwards.
		expect(outcomes[0]).toMatchObject({ status: "ok" });
		expect(await listingCount()).toBeGreaterThan(0);
		const after = await row(created.id);
		expect(after.paused_at).not.toBeNull();
		expect(after.last_status).toBe("ok");
		expect(after.lease_until).toBeNull();

		// And nothing further is read until it is resumed.
		const later = new Date(now.getTime() + 7 * 86_400_000);
		expect(await poll.pollDueSources({ now: later, fetchImpl })).toEqual([]);
		expect(fetchImpl).toHaveBeenCalledTimes(1);
	});

	it("does not start a second read of a board when it is paused and resumed during a read", async () => {
		const created = await source();
		fixture.allowed = true;
		let release: () => void = () => undefined;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const fetchImpl = vi.fn(async () => {
			await gate;
			return respond();
		});
		const running = poll.pollDueSources({ now, fetchImpl });
		await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));

		await poll.pauseSource(created.id, now);
		await poll.resumeSource(created.id, now);
		// Another worker's tick during the first read finds the lease still held.
		expect(await poll.pollDueSources({ now, fetchImpl })).toEqual([]);
		expect(fetchImpl).toHaveBeenCalledTimes(1);
		release();
		await running;
		expect(fetchImpl).toHaveBeenCalledTimes(1);
	});

	it("backs off after failures and resume clears the backoff for an operator who has fixed the cause", async () => {
		const created = await source();
		fixture.allowed = true;
		const failing = vi.fn(async () => new Response("nope", { status: 500 }));
		await poll.pollDueSources({ now, fetchImpl: failing, random: () => 0.5 });
		const failed = await row(created.id);
		expect(failed.consecutive_failures).toBe(1);
		expect(failed.backoff_until.getTime()).toBeGreaterThan(now.getTime());
		expect(await poll.pollDueSources({ now, fetchImpl: failing })).toEqual([]);
		expect(failing).toHaveBeenCalledTimes(1);

		await poll.resumeSource(created.id, now);
		const cleared = await row(created.id);
		expect(cleared).toMatchObject({ consecutive_failures: 0, backoff_until: null, last_status: "never" });
	});

	describe("feeds read as XML and lists completed by detail calls (fixtures, never the live APIs)", () => {
		const noWait = async () => {};
		it("reads a Personio XML feed and names the employer from the board when the feed does not", async () => {
			await source({
				adapter: "personio",
				registryId: "personio",
				boardToken: "fictionallogistics",
				label: "Fictional Logistics",
			});
			fixture.allowed = true;
			const xml = (await readFile(new URL("./adapters/fixtures/personio.xml", import.meta.url), "utf8")).replace(
				/<position>\s*<id>1000003[\s\S]*?<\/position>/,
				"",
			);
			const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
				expect((init?.headers as Record<string, string> | undefined)?.accept).toBe("application/xml, text/xml");
				return new Response(xml, { status: 200, headers: { "content-type": "text/xml" } });
			});
			const outcomes = await poll.pollDueSources({ now, fetchImpl, sleep: noWait });
			expect(outcomes[0]).toMatchObject({ status: "ok", inserted: 2 });
			const companies = (await pool.query("SELECT company FROM job_listing ORDER BY external_id")).rows.map(
				(entry) => entry.company,
			);
			expect(companies).toEqual(["Fictional Logistics GmbH", "Fictional Logistics"]);
		});

		it("fetches SmartRecruiters job text once per new posting, then keeps the stored text without asking again", async () => {
			await source({ adapter: "smartrecruiters", registryId: "smartrecruiters", boardToken: "FictionalGroup" });
			fixture.allowed = true;
			const list = JSON.parse(
				await readFile(new URL("./adapters/fixtures/smartrecruiters.json", import.meta.url), "utf8"),
			) as { totalFound: number; content: { id: string }[] };
			list.content = list.content.filter((entry) => /^\d+$/.test(entry.id));
			list.totalFound = list.content.length;
			const detail = JSON.parse(
				await readFile(new URL("./adapters/fixtures/smartrecruiters-detail.json", import.meta.url), "utf8"),
			) as { id: string };
			const urls: string[] = [];
			const fetchImpl = vi.fn(async (input: string | URL | Request) => {
				const url = String(input);
				urls.push(url);
				const id = /\/postings\/(\d+)$/.exec(url)?.[1];
				return new Response(JSON.stringify(id ? { ...detail, id } : list), { status: 200 });
			});
			const first = await poll.pollDueSources({ now, fetchImpl, sleep: noWait });
			expect(first[0]).toMatchObject({ status: "ok", inserted: 2 });
			expect(urls).toHaveLength(3);
			const stored = (await pool.query("SELECT description, apply_url FROM job_listing ORDER BY external_id")).rows;
			expect(stored[0].description).toContain("Design bridges.");
			expect(stored[0].apply_url).toMatch(/^https:\/\/jobs\.smartrecruiters\.com\//);

			urls.length = 0;
			const later = new Date(now.getTime() + 2 * 86_400_000);
			const second = await poll.pollDueSources({ now: later, fetchImpl, sleep: noWait });
			expect(second[0]).toMatchObject({ status: "ok", inserted: 0 });
			// Only the list: both postings are known, so no detail call, and their stored text is unchanged.
			expect(urls).toHaveLength(1);
			const again = (await pool.query("SELECT description FROM job_listing ORDER BY external_id")).rows;
			expect(again[0].description).toBe(stored[0].description);
			const updated = (await pool.query("SELECT outcome, updated FROM job_source_run ORDER BY started_at DESC LIMIT 1"))
				.rows[0];
			expect(updated).toMatchObject({ outcome: "ok", updated: 0 });
		});
	});

	describe("NAV's change log (a fixture, never the live feed)", () => {
		const noWait = async () => {};
		it("starts 12 hours back, stores new ads with their text, and later closes only what NAV marks inactive", async () => {
			await source({ adapter: "nav", registryId: "nav-norway", boardToken: "alle", label: "NAV Norway" });
			fixture.allowed = true;
			const feed = JSON.parse(
				await readFile(new URL("./adapters/fixtures/nav-feed.json", import.meta.url), "utf8"),
			) as {
				items: { _feed_entry: { uuid: string; status: string } }[];
			};
			const entry = JSON.parse(
				await readFile(new URL("./adapters/fixtures/nav-entry.json", import.meta.url), "utf8"),
			) as {
				uuid: string;
				ad_content: { uuid: string };
			};
			let page: unknown = feed;
			const requests: { url: string; headers: Record<string, string> }[] = [];
			const fetchImpl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
				const url = String(input);
				requests.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
				const uuid = /\/feedentry\/([0-9a-f-]+)$/.exec(url)?.[1];
				const body = uuid ? { ...entry, uuid, ad_content: { ...entry.ad_content, uuid } } : page;
				return new Response(JSON.stringify(body), { status: 200 });
			});
			const first = await poll.pollDueSources({ now, fetchImpl, sleep: noWait });
			expect(first[0]).toMatchObject({ status: "ok", inserted: 2, closed: 0 });
			expect(requests[0]?.headers).toMatchObject({
				authorization: "Bearer synthetic-nav-token",
				"if-modified-since": "Wed, 18 Nov 2026 21:00:00 GMT",
			});
			expect(requests[0]?.headers["if-none-match"]).toBeUndefined();
			expect(requests.filter((request) => request.url.includes("/feedentry/"))).toHaveLength(2);
			const stored = (await pool.query("SELECT external_id, description, status FROM job_listing ORDER BY external_id"))
				.rows;
			expect(stored.map((row) => row.status)).toEqual(["open", "open"]);
			expect(stored[0].description).toContain("TypeScript");

			// A later page marks the first ad inactive and leaves the second out: only the first closes.
			page = {
				...feed,
				items: [
					{
						...feed.items[0],
						_feed_entry: { ...feed.items[0]?._feed_entry, status: "INACTIVE", title: "", businessName: "" },
					},
				],
			};
			requests.length = 0;
			const later = new Date(now.getTime() + 86_400_000);
			const second = await poll.pollDueSources({ now: later, fetchImpl, sleep: noWait });
			expect(second[0]).toMatchObject({ status: "ok", inserted: 0, closed: 1 });
			expect(requests).toHaveLength(1);
			const after = (await pool.query("SELECT external_id, status FROM job_listing ORDER BY external_id")).rows;
			expect(after.map((row) => [row.external_id.slice(0, 2), row.status])).toEqual([
				["11", "closed"],
				["22", "open"],
			]);
		});
	});
});
