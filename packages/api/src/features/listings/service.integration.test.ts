import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";

const fixture = vi.hoisted(() => ({ db: undefined as ReturnType<typeof drizzle> | undefined, sample: true }));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));
vi.mock("@reactive-resume/env/server", () => ({
	env: {
		APP_URL: "http://localhost:3000",
		AUTH_SECRET: "isolated-listings-secret-at-least-32-characters",
		DATABASE_URL: "unused",
		STORAGE_BACKEND: "local",
		get FLAG_ENABLE_SAMPLE_LISTINGS() {
			return fixture.sample;
		},
		FLAG_ENABLE_JOB_SOURCE_FETCH: false,
		FLAG_DISABLE_API_RATE_LIMIT: true,
	},
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL ?? process.env.COVER_LETTER_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("Discover listings: real rows, owner isolation and listing lifecycle", () => {
	let pool: Pool;
	let admin: Pool;
	let router: typeof import("./router").listingsRouter;
	let store: typeof import("./store");
	let registers: typeof import("./register-import");
	let digest: typeof import("./digest");
	const namespace = `listings_${randomUUID().replaceAll("-", "")}`;
	const getDb = () => {
		if (!fixture.db) throw new Error("Fixture unavailable");
		return fixture.db;
	};
	const api = (userId = "alice") =>
		createRouterClient(router, {
			context: {
				locale: "en-US",
				reqHeaders: new Headers(),
				authentication: { user: { id: userId }, method: "session", permissions: ["read", "write", "delete"] },
			} as never,
		});

	beforeAll(async () => {
		admin = new Pool({ connectionString: databaseUrl });
		await admin.query(`CREATE SCHEMA ${namespace}`);
		pool = new Pool({
			connectionString: databaseUrl,
			max: 4,
			application_name: namespace,
			options: `-c search_path=${namespace}`,
		});
		fixture.db = drizzle({ client: pool });
		const migrations = new URL("../../../../../migrations/", import.meta.url);
		for (const name of (await readdir(migrations)).filter((entry) => /^\d+_/.test(entry)).sort()) {
			await pool.query(
				(await readFile(new URL(`${name}/migration.sql`, migrations), "utf8")).replaceAll('"public".', ""),
			);
		}
		router = (await import("./router")).listingsRouter;
		store = await import("./store");
		registers = await import("./register-import");
		digest = await import("./digest");
	}, 60_000);
	afterAll(async () => {
		await pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${namespace} CASCADE`);
		await admin?.end();
	});
	beforeEach(async () => {
		fixture.sample = true;
		await getDb().delete(tables.jobListing);
		await getDb().delete(tables.jobSource);
		await getDb().delete(tables.savedSearch);
		await getDb().delete(tables.sponsorRegisterEntry);
		await getDb().delete(tables.user);
		await getDb().delete(tables.releasedUsername);
		await getDb()
			.insert(tables.user)
			.values(
				["alice", "bob"].map((id) => ({
					id,
					name: id,
					email: `${id}@example.test`,
					username: id,
					displayUsername: id,
				})),
			);
	});

	const search = (userId: string, input: Record<string, unknown> = {}) =>
		api(userId).search({ tab: "search", query: {}, ...input } as never);

	it("shows only labelled sample listings when enabled and nothing when the flag is off", async () => {
		const first = await search("alice");
		expect(first.items.length).toBeGreaterThan(0);
		expect(first.items.every((item) => item.isSample)).toBe(true);
		expect(first.hasSample).toBe(true);
		// No live listing exists, so a person is told there is no coverage rather than "no match".
		expect(first.liveListingCount).toBe(0);

		fixture.sample = false;
		const off = await search("alice");
		expect(off.items).toHaveLength(0);
		const coverage = await api("alice").coverage({});
		expect(coverage.sampleEnabled).toBe(false);
		expect(coverage.sources).toHaveLength(0);
	});

	it("reports each source's open, unchecked and closed listings", async () => {
		await search("alice");
		const before = (await api("alice").coverage({})).sources[0];
		if (!before) throw new Error("Expected the sample source");
		const [open] = await getDb()
			.select({ id: tables.jobListing.id })
			.from(tables.jobListing)
			.where(and(eq(tables.jobListing.sourceId, before.id), eq(tables.jobListing.status, "open")))
			.limit(1);
		if (!open) throw new Error("Expected an open listing");
		await getDb()
			.update(tables.jobListing)
			.set({ lastCheckedAt: new Date(Date.now() - 30 * 86_400_000) })
			.where(eq(tables.jobListing.id, open.id));
		const stale = (await api("alice").coverage({})).sources[0];
		expect(stale?.staleOpenCount).toBe(before.staleOpenCount + 1);
		await getDb().update(tables.jobListing).set({ status: "closed" }).where(eq(tables.jobListing.id, open.id));
		const closed = (await api("alice").coverage({})).sources[0];
		expect(closed).toMatchObject({
			openCount: before.openCount - 1,
			staleOpenCount: before.staleOpenCount,
			closedCount: before.closedCount + 1,
		});
	});

	it("keeps saved, dismissed and prepared state private to the person who set it", async () => {
		const { items } = await search("alice");
		const target = items[0];
		if (!target) throw new Error("Expected a sample listing");
		await api("alice").setState({ id: target.id, state: "saved" });

		const aliceSaved = await search("alice", { tab: "saved" });
		expect(aliceSaved.items.map((item) => item.id)).toEqual([target.id]);
		const bobSaved = await search("bob", { tab: "saved" });
		expect(bobSaved.items).toHaveLength(0);
		expect((await api("bob").get({ id: target.id })).userState).toBeNull();

		await api("alice").setState({ id: target.id, state: "dismissed" });
		expect((await search("alice")).items.some((item) => item.id === target.id)).toBe(false);
		expect((await search("bob")).items.some((item) => item.id === target.id)).toBe(true);

		const prepared = await api("alice").prepareApplication({ id: target.id });
		expect(prepared.created).toBe(true);
		const again = await api("alice").prepareApplication({ id: target.id });
		expect(again).toEqual({ applicationId: prepared.applicationId, created: false });
		const owners = (await pool.query("SELECT user_id, status, source_url FROM application")).rows;
		expect(owners).toHaveLength(1);
		expect(owners[0]).toMatchObject({ user_id: "alice", status: "saved", source_url: target.listingUrl });
		// The listing now points at Alice's application only for Alice.
		expect((await api("alice").get({ id: target.id })).applicationId).toBe(prepared.applicationId);
		expect((await api("alice").get({ id: target.id })).applicationStatus).toBe("saved");
		expect((await api("bob").get({ id: target.id })).applicationStatus).toBeNull();
		expect((await api("bob").get({ id: target.id })).applicationId).toBeNull();
	});

	it("keeps the reason for setting a listing aside, and employer follow or hide, private to the person", async () => {
		const { items } = await search("alice");
		const target = items[0];
		if (!target) throw new Error("Expected a sample listing");
		await api("alice").setState({ id: target.id, state: "dismissed", reason: "wrong-level" });
		const set = await search("alice", { tab: "dismissed" });
		expect(set.items[0]).toMatchObject({ id: target.id, dismissReason: "wrong-level" });
		expect((await api("bob").get({ id: target.id })).dismissReason).toBeNull();
		// A reason only belongs to a dismissed listing: saving it afterwards clears it.
		await api("alice").setState({ id: target.id, state: "saved", reason: "pay" });
		expect((await api("alice").get({ id: target.id })).dismissReason).toBeNull();

		const second = items.find((item) => item.company !== target.company);
		if (!second) throw new Error("Expected a second employer");
		await api("alice").setEmployerPreference({ id: second.id, kind: "hide" });
		expect((await search("alice")).items.some((item) => item.company === second.company)).toBe(false);
		expect((await search("bob")).items.some((item) => item.company === second.company)).toBe(true);
		expect((await api("alice").get({ id: second.id })).employerPreference).toBe("hide");
		expect((await api("bob").get({ id: second.id })).employerPreference).toBeNull();
		expect(await api("bob").employerPreferences.list({})).toEqual([]);
		const listed = await api("alice").employerPreferences.list({});
		expect(listed).toEqual([{ employerNorm: expect.any(String), label: second.company, kind: "hide" }]);

		// A person's own saved list still shows a hidden employer's listing they chose to keep.
		await api("alice").setState({ id: second.id, state: "saved" });
		expect((await search("alice", { tab: "saved" })).items.map((item) => item.id)).toContain(second.id);

		// Another person cannot clear it; the owner can.
		await api("bob").employerPreferences.clear({ employerNorm: listed[0]?.employerNorm ?? "" });
		expect(await api("alice").employerPreferences.list({})).toHaveLength(1);
		await api("alice").employerPreferences.clear({ employerNorm: listed[0]?.employerNorm ?? "" });
		expect(await api("alice").employerPreferences.list({})).toEqual([]);
	});

	it("puts followed employers first and refuses to follow an employer that is not on a visible listing", async () => {
		const { items } = await search("alice", { sort: "best" });
		const last = items.at(-1);
		if (!last) throw new Error("Expected listings");
		await api("alice").setEmployerPreference({ id: last.id, kind: "follow" });
		const after = await search("alice", { sort: "best" });
		expect(after.items[0]?.company).toBe(last.company);
		expect(after.items[0]?.employerPreference).toBe("follow");
		await expect(api("alice").setEmployerPreference({ id: "does-not-exist", kind: "follow" })).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
		fixture.sample = false;
		await expect(api("alice").setEmployerPreference({ id: last.id, kind: "follow" })).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
	});

	it("refuses another person's saved search and caps how many a person can keep", async () => {
		const created = await api("alice").savedSearches.create({
			name: "Mine",
			query: { roles: ["data"] },
			notify: "off",
		});
		expect(await api("bob").savedSearches.list({})).toEqual([]);
		await expect(api("bob").savedSearches.update({ id: created.id, name: "Stolen" })).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
		await expect(api("bob").savedSearches.delete({ id: created.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
		await api("alice").savedSearches.update({ id: created.id, paused: true });
		expect((await api("alice").savedSearches.list({}))[0]?.pausedAt).not.toBeNull();
		for (let index = 1; index < 20; index++)
			await api("alice").savedSearches.create({ name: `S${index}`, query: {}, notify: "off" });
		await expect(
			api("alice").savedSearches.create({ name: "One too many", query: {}, notify: "off" }),
		).rejects.toMatchObject({ code: "CONFLICT" });
		await api("alice").savedSearches.delete({ id: created.id });
		expect((await api("alice").savedSearches.list({})).length).toBe(19);
	});

	it("answers unknown details according to the person's own policy and says how many it hid", async () => {
		const strict = await search("alice", { query: { arrangements: ["remote"], unknowns: "exclude" } });
		const lenient = await search("alice", { query: { arrangements: ["remote"], unknowns: "include" } });
		expect(strict.total).toBeLessThanOrEqual(lenient.total);
		expect(strict.hiddenByUnknowns + strict.total).toBe(lenient.total);
	});

	it("never closes listings on a partial read, closes after three missed complete reads and reopens on return", async () => {
		const { buildSampleListings } = await import("./sample-data");
		const now = new Date("2026-11-01T10:00:00Z");
		const feed = buildSampleListings(now)
			.filter((entry) => entry.board === "a" && !entry.closed)
			.map((entry) => entry.listing);
		const [source] = await getDb()
			.insert(tables.jobSource)
			.values({
				adapter: "sample",
				boardToken: "life",
				label: "Lifecycle",
				registryId: "sample-listings",
				isSample: true,
			})
			.returning();
		if (!source) throw new Error("source");
		const ref = { id: source.id, isSample: true };
		const status = async () =>
			(
				await pool.query(
					"SELECT external_id, status, first_seen_at, missing_polls FROM job_listing ORDER BY external_id",
				)
			).rows;

		await store.applyBoardRead(getDb() as never, ref, feed, true, now);
		const initial = await status();
		expect(initial.length).toBe(feed.length);

		const kept = feed.slice(1);
		await store.applyBoardRead(getDb() as never, ref, kept, false, new Date(now.getTime() + 3600_000));
		expect((await status()).every((row) => row.status === "open")).toBe(true);

		for (let poll = 1; poll <= 3; poll++)
			await store.applyBoardRead(getDb() as never, ref, kept, true, new Date(now.getTime() + poll * 86_400_000));
		const afterMisses = await status();
		const removed = afterMisses.find((row) => row.external_id === feed[0]?.externalId);
		expect(removed?.status).toBe("closed");
		expect(afterMisses.filter((row) => row.status === "open")).toHaveLength(feed.length - 1);

		await store.applyBoardRead(getDb() as never, ref, feed, true, new Date(now.getTime() + 5 * 86_400_000));
		const reopened = (await status()).find((row) => row.external_id === feed[0]?.externalId);
		expect(reopened?.status).toBe("open");
		// First-seen survives the whole round trip.
		expect(new Date(reopened?.first_seen_at).getTime()).toBe(
			new Date(initial.find((row) => row.external_id === feed[0]?.externalId)?.first_seen_at).getTime(),
		);
	});
	it("looks up only your own application's employer, and says when no register is held", async () => {
		fixture.sample = false;
		const [mine] = await getDb()
			.insert(tables.application)
			.values({ userId: "alice", company: "Fictional Two", role: "Analyst", targetCountry: "GB" })
			.returning({ id: tables.application.id });
		const id = mine?.id ?? "";
		expect(await api("alice").registerCheck({ applicationId: id })).toEqual({
			country: "GB",
			registers: [],
			matches: [],
		});
		await registers.importRegister(
			getDb() as never,
			{
				market: "GB",
				registerName: "Test register",
				sourceUrl: "https://example.invalid/register",
				registerDate: "2026-11-01",
			},
			[{ organisation: "Fictional Two Ltd", route: "Skilled Worker", rating: "A" }],
		);
		const found = await api("alice").registerCheck({ applicationId: id });
		expect(found.registers).toEqual([{ registerName: "Test register", registerDate: "2026-11-01" }]);
		expect(found.matches.map((match) => match.organisation)).toEqual(["Fictional Two Ltd"]);
		await expect(api("bob").registerCheck({ applicationId: id })).rejects.toMatchObject({ code: "NOT_FOUND" });
	});

	it("replaces one register in a single step, refuses an empty file and keeps registers apart by market", async () => {
		const meta = {
			market: "GB",
			registerName: "Test register",
			sourceUrl: "https://example.invalid/register",
			registerDate: "2026-11-01",
		};
		const first = [
			{ organisation: "Fictional One Ltd", route: "Skilled Worker", rating: "A" },
			{ organisation: "Fictional Two Ltd", route: null, rating: null },
		];
		await registers.importRegister(getDb() as never, meta, first);
		await registers.importRegister(
			getDb() as never,
			{ ...meta, market: "NL", registerName: "Other register" },
			first.slice(0, 1),
		);
		await registers.importRegister(getDb() as never, meta, first.slice(1));
		const rows = (
			await pool.query("SELECT market, organisation FROM sponsor_register_entry ORDER BY market, organisation")
		).rows;
		expect(rows).toEqual([
			{ market: "GB", organisation: "Fictional Two Ltd" },
			{ market: "NL", organisation: "Fictional One Ltd" },
		]);
		await expect(registers.importRegister(getDb() as never, meta, [])).rejects.toThrow(/empty/);
		await expect(
			registers.importRegister(getDb() as never, { ...meta, sourceUrl: "http://example.invalid" }, first),
		).rejects.toThrow(/https/);
		// Sample data is switched off here, so only the imported registers are counted.
		fixture.sample = false;
		const coverage = await api("alice").coverage({});
		expect(coverage.registers.map((row) => row.market).toSorted()).toEqual(["GB", "NL"]);
	});
	it("writes one in-app digest per window for a search with new live listings, and none for paused or sample-only matches", async () => {
		const { buildSampleListings } = await import("./sample-data");
		const now = new Date("2026-11-10T09:00:00Z");
		const listings = buildSampleListings(now)
			.filter((entry) => !entry.closed)
			.slice(0, 3)
			.map((entry) => entry.listing);
		const twoDaysAgo = new Date(now.getTime() - 2 * 86_400_000);
		const searches = await getDb()
			.insert(tables.savedSearch)
			.values([
				{ userId: "alice", name: "Active", query: {}, notify: "daily", lastRunAt: twoDaysAgo },
				{ userId: "alice", name: "Paused", query: {}, notify: "daily", lastRunAt: twoDaysAgo, pausedAt: now },
				{ userId: "bob", name: "Off", query: {}, notify: "off", lastRunAt: twoDaysAgo },
			])
			.returning();
		expect(searches).toHaveLength(3);

		// Only sample listings exist: no notice, and the window still advances.
		const [sampleSource] = await getDb()
			.insert(tables.jobSource)
			.values({ adapter: "sample", boardToken: "d1", label: "Sample", registryId: "sample-listings", isSample: true })
			.returning();
		if (!sampleSource) throw new Error("source");
		await store.applyBoardRead(
			getDb() as never,
			{ id: sampleSource.id, isSample: true },
			listings,
			true,
			new Date(now.getTime() - 3600_000),
		);
		expect(await digest.runSavedSearchDigests(now)).toMatchObject({ notified: 0 });
		await getDb().update(tables.savedSearch).set({ lastRunAt: twoDaysAgo });

		// A live (non-sample) source with new listings notifies exactly the active search.
		const [liveSource] = await getDb()
			.insert(tables.jobSource)
			.values({
				adapter: "greenhouse",
				boardToken: "fictional",
				label: "Fictional board",
				registryId: "greenhouse-board",
			})
			.returning();
		if (!liveSource) throw new Error("source");
		await store.applyBoardRead(
			getDb() as never,
			{ id: liveSource.id, isSample: false },
			listings.map((listing) => ({ ...listing, externalId: `live-${listing.externalId}` })),
			true,
			new Date(now.getTime() - 3600_000),
		);
		const first = await digest.runSavedSearchDigests(now);
		expect(first.notified).toBe(1);
		const notices = (await pool.query("SELECT user_id, notice, application_id FROM career_notification")).rows;
		expect(notices).toHaveLength(1);
		expect(notices[0]).toMatchObject({ user_id: "alice", application_id: null });
		expect(notices[0].notice).toMatchObject({ type: "listings", name: "Active" });
		// The same window never notifies twice.
		expect((await digest.runSavedSearchDigests(now)).checked).toBe(0);
		expect((await pool.query("SELECT count(*)::int AS n FROM career_notification")).rows[0].n).toBe(1);
	});
	it("lets only an operator pause and resume a shared source, and never the sample source", async () => {
		await getDb().insert(tables.user).values({
			id: "ops",
			name: "ops",
			email: "ops@example.test",
			username: "ops",
			displayUsername: "ops",
			role: "admin",
		});
		const [live] = await getDb()
			.insert(tables.jobSource)
			.values({
				adapter: "greenhouse",
				boardToken: "fictional",
				label: "Fictional board",
				registryId: "greenhouse-board",
			})
			.returning();
		if (!live) throw new Error("source");

		// An ordinary account is refused and the source is untouched; coverage says it cannot manage sources.
		await expect(api("alice").sources.setPaused({ id: live.id, paused: true })).rejects.toMatchObject({
			code: "FORBIDDEN",
		});
		expect((await api("alice").coverage({})).canManageSources).toBe(false);
		expect(
			(await pool.query("SELECT paused_at FROM job_source WHERE id = $1", [live.id])).rows[0].paused_at,
		).toBeNull();

		// Neither an API key nor an OAuth bearer grant is an operator session, even for an admin account: each is
		// covered on its own, for the action and for what coverage tells the page.
		const asMethod = (method: "apiKey" | "bearer") =>
			createRouterClient(router, {
				context: {
					locale: "en-US",
					reqHeaders: new Headers(),
					authentication: { user: { id: "ops" }, method, permissions: ["read", "write", "delete"] },
				} as never,
			});
		for (const method of ["apiKey", "bearer"] as const) {
			await expect(asMethod(method).sources.setPaused({ id: live.id, paused: true })).rejects.toMatchObject({
				code: "FORBIDDEN",
			});
			expect((await asMethod(method).coverage({})).canManageSources).toBe(false);
		}
		expect(
			(await pool.query("SELECT paused_at FROM job_source WHERE id = $1", [live.id])).rows[0].paused_at,
		).toBeNull();

		expect((await api("ops").coverage({})).canManageSources).toBe(true);
		const paused = await api("ops").sources.setPaused({ id: live.id, paused: true });
		expect(paused.pausedAt).not.toBeNull();
		expect((await api("ops").coverage({})).sources.find((source) => source.id === live.id)?.pausedAt).not.toBeNull();

		const resumed = await api("ops").sources.setPaused({ id: live.id, paused: false });
		expect(resumed.pausedAt).toBeNull();

		// The sample source and unknown ids are not found.
		await search("alice");
		const sample = (await pool.query("SELECT id FROM job_source WHERE is_sample = true")).rows[0];
		await expect(api("ops").sources.setPaused({ id: sample.id, paused: true })).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
		await expect(api("ops").sources.setPaused({ id: "missing", paused: true })).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
	});

	describe("job-source approvals in the admin screen (D-087)", () => {
		const addOps = () =>
			getDb().insert(tables.user).values({
				id: "ops",
				name: "Ops Person",
				email: "ops@example.test",
				username: "ops",
				displayUsername: "ops",
				role: "admin",
			});
		const scope = "Show remote UK jobs to signed-in users, credited to Jobicy";
		beforeEach(async () => {
			await getDb().delete(tables.jobSourceApproval);
			await getDb().delete(tables.jobSourceTerms);
		});

		it("refuses every admin action to an ordinary account and to non-session access, and changes nothing", async () => {
			await addOps();
			await expect(api("alice").sources.admin({})).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(api("alice").sources.approve({ registryId: "jobicy", scope })).rejects.toMatchObject({
				code: "FORBIDDEN",
			});
			await expect(api("alice").sources.revoke({ registryId: "jobicy" })).rejects.toMatchObject({
				code: "FORBIDDEN",
			});
			await expect(
				api("alice").sources.addBoard({ adapter: "jobicy", token: "uk", label: "Jobicy UK" }),
			).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(api("alice").sources.readNow({ id: "any-board" })).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(api("alice").sources.runs({ limit: 10 })).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(api("alice").sources.updateBoard({ id: "any", label: "x" })).rejects.toMatchObject({
				code: "FORBIDDEN",
			});
			await expect(api("alice").sources.retireBoard({ id: "any" })).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(api("alice").sources.removeBoard({ id: "any" })).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(
				api("alice").sources.updateTerms({
					registryId: "jobicy",
					status: "prohibited",
					restrictions: [],
					evidence: [],
					attribution: null,
					note: "Trying to change terms",
				}),
			).rejects.toMatchObject({ code: "FORBIDDEN" });
			const viaKey = createRouterClient(router, {
				context: {
					locale: "en-US",
					reqHeaders: new Headers(),
					authentication: { user: { id: "ops" }, method: "apiKey", permissions: ["read", "write", "delete"] },
				} as never,
			});
			await expect(viaKey.sources.approve({ registryId: "jobicy", scope })).rejects.toMatchObject({
				code: "FORBIDDEN",
			});
			expect((await pool.query("SELECT count(*)::int AS n FROM job_source_approval")).rows[0].n).toBe(0);
			expect((await pool.query("SELECT count(*)::int AS n FROM job_source WHERE is_sample = false")).rows[0].n).toBe(0);
		});

		it("records an approval with the approver and scope, shows it, and keeps it in the history after revoking", async () => {
			await addOps();
			await api("ops").sources.approve({ registryId: "jobicy", scope });
			const view = await api("ops").sources.admin({});
			const jobicy = view.sources.find((source) => source.id === "jobicy");
			expect(jobicy?.approval).toMatchObject({ scope, approvedByName: "Ops Person" });
			// Approved, but reading stays off until the operator switch is on.
			expect(jobicy?.gate).toBe("operator-off");
			await expect(api("ops").sources.approve({ registryId: "jobicy", scope })).rejects.toMatchObject({
				code: "CONFLICT",
			});
			await api("ops").sources.revoke({ registryId: "jobicy" });
			const after = await api("ops").sources.admin({});
			expect(after.sources.find((source) => source.id === "jobicy")?.approval).toBeNull();
			expect(after.history[0]).toMatchObject({ registryId: "jobicy", revokedByName: "Ops Person" });
			await expect(api("ops").sources.revoke({ registryId: "jobicy" })).rejects.toMatchObject({ code: "NOT_FOUND" });
		});

		it("refuses what can't be approved: the link reader, a missing licence, a vague scope", async () => {
			await addOps();
			await expect(
				api("ops").sources.approve({ registryId: "arbitrary-url", scope: "Read any page a user links to" }),
			).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await expect(
				api("ops").sources.approve({ registryId: "adzuna", scope: "Show Adzuna listings to users" }),
			).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await api("ops").sources.approve({
				registryId: "adzuna",
				scope: "Show Adzuna listings to users",
				licenceReference: "Adzuna commercial licence, signed 2026-12-01",
			});
			await expect(api("ops").sources.approve({ registryId: "careerjet", scope })).rejects.toMatchObject({
				code: "BAD_REQUEST",
			});
		});

		it("lists recent reads newest first, filters by board and outcome, and counts the last day", async () => {
			await addOps();
			const now = new Date();
			const [board, other] = await getDb()
				.insert(tables.jobSource)
				.values([
					{ adapter: "jobicy", boardToken: "uk", label: "Jobicy UK", registryId: "jobicy" },
					{ adapter: "jobtech", boardToken: "latest", label: "Sweden", registryId: "jobtech-sweden" },
				])
				.returning();
			if (!board || !other) throw new Error("boards");
			const at = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
			await getDb()
				.insert(tables.jobSourceRun)
				.values([
					{ sourceId: board.id, startedAt: at(30), outcome: "ok", inserted: 5, entries: 5, parsed: 5, httpStatus: 200 },
					{
						sourceId: board.id,
						startedAt: at(10),
						outcome: "quarantined",
						reason: "low-yield",
						entries: 10,
						parsed: 2,
					},
					{ sourceId: other.id, startedAt: at(5), outcome: "error", reason: "timeout" },
					{ sourceId: board.id, startedAt: at(60 * 30), outcome: "ok" },
				]);
			const all = await api("ops").sources.runs({ limit: 50 });
			expect(all.runs.map((run) => run.outcome)).toEqual(["error", "quarantined", "ok", "ok"]);
			expect(all.runs[0]).toMatchObject({ board: "latest", registryId: "jobtech-sweden", reason: "timeout" });
			// The read 30 hours ago is listed but not counted in the last day.
			expect(all.lastDay).toEqual({ total: 3, ok: 1, partial: 0, unchanged: 0, quarantined: 1, error: 1 });
			const one = await api("ops").sources.runs({ sourceId: board.id, limit: 50 });
			expect(one.runs).toHaveLength(3);
			expect(one.lastDay.total).toBe(2);
			const failed = await api("ops").sources.runs({ outcome: "quarantined", limit: 50 });
			expect(failed.runs.map((run) => run.reason)).toEqual(["low-yield"]);
			expect((await api("ops").sources.runs({ limit: 1 })).runs).toHaveLength(1);
		});

		it("renames a board, changes its interval, and removes it only when nobody's records depend on it", async () => {
			await addOps();
			const { buildSampleListings } = await import("./sample-data");
			const now = new Date();
			const [board] = await getDb()
				.insert(tables.jobSource)
				.values({ adapter: "jobicy", boardToken: "uk", label: "Jobicy UK", registryId: "jobicy" })
				.returning();
			if (!board) throw new Error("board");
			const feed = buildSampleListings(now)
				.filter((entry) => entry.board === "a" && !entry.closed)
				.map((entry) => entry.listing)
				.slice(0, 3);
			await store.applyBoardRead(getDb() as never, { id: board.id, isSample: false }, feed, true, now);

			await api("ops").sources.updateBoard({ id: board.id, label: "Jobicy, United Kingdom", intervalMinutes: 120 });
			const row = (await pool.query("SELECT label, poll_interval_seconds FROM job_source WHERE id = $1", [board.id]))
				.rows[0];
			expect(row).toEqual({ label: "Jobicy, United Kingdom", poll_interval_seconds: 7200 });
			await expect(api("ops").sources.updateBoard({ id: board.id, intervalMinutes: 5 })).rejects.toMatchObject({
				code: "BAD_REQUEST",
			});
			const view = await api("ops").sources.admin({});
			expect(view.sources.find((source) => source.id === "jobicy")?.boards[0]).toMatchObject({
				listingCount: 3,
				inUse: 0,
				pollIntervalSeconds: 7200,
			});

			// Alice saves one of its listings: removing the board would delete that, so it is refused.
			const listing = (await pool.query("SELECT id FROM job_listing WHERE source_id = $1 LIMIT 1", [board.id])).rows[0];
			await getDb().insert(tables.jobListingState).values({ userId: "alice", listingId: listing.id, state: "saved" });
			await expect(api("ops").sources.removeBoard({ id: board.id })).rejects.toMatchObject({ code: "CONFLICT" });

			// Stop and close keeps her record and takes the listings out of search.
			const retired = await api("ops").sources.retireBoard({ id: board.id });
			expect(retired.closed).toBe(3);
			expect(
				(await pool.query("SELECT paused_at FROM job_source WHERE id = $1", [board.id])).rows[0].paused_at,
			).not.toBeNull();
			expect((await pool.query("SELECT count(*)::int AS n FROM job_listing_state")).rows[0].n).toBe(1);

			// Once nobody depends on it, it can be removed with its listings.
			await getDb().delete(tables.jobListingState);
			await api("ops").sources.removeBoard({ id: board.id });
			expect(
				(await pool.query("SELECT count(*)::int AS n FROM job_listing WHERE source_id = $1", [board.id])).rows[0].n,
			).toBe(0);
			await expect(api("ops").sources.removeBoard({ id: board.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
		});

		it("edits terms as a new version: prohibited blocks approval, a change after approval is flagged, credit follows", async () => {
			await addOps();
			const edit = (status: "unreviewed" | "licence-required" | "prohibited", extra: Record<string, unknown> = {}) =>
				api("ops").sources.updateTerms({
					registryId: "jobicy",
					status,
					restrictions: ["Credit Jobicy with a link"],
					evidence: [{ kind: "terms", reference: "https://jobicy.com/terms", date: "2026-12-04" }],
					attribution: "Source: Jobicy (edited)",
					note: "Re-read the terms page",
					...extra,
				});
			await api("ops").sources.approve({ registryId: "jobicy", scope });
			await edit("unreviewed");
			let jobicy = (await api("ops").sources.admin({})).sources.find((source) => source.id === "jobicy");
			expect(jobicy).toMatchObject({
				restrictions: ["Credit Jobicy with a link"],
				attribution: "Source: Jobicy (edited)",
				termsEdit: { editedByName: "Ops Person", changedSinceApproval: true },
			});
			expect(jobicy?.registryTerms.attribution).toContain("Jobicy");
			expect(jobicy?.termsHistory).toHaveLength(1);

			// Prohibited: the approval no longer opens it, and a new approval is refused.
			await edit("prohibited");
			jobicy = (await api("ops").sources.admin({})).sources.find((source) => source.id === "jobicy");
			expect(jobicy).toMatchObject({ status: "prohibited", approvable: false, gate: "not-approved" });
			await api("ops").sources.revoke({ registryId: "jobicy" });
			await expect(api("ops").sources.approve({ registryId: "jobicy", scope })).rejects.toMatchObject({
				code: "BAD_REQUEST",
			});

			// Licence required: an approval needs the licence reference.
			await edit("licence-required");
			await expect(api("ops").sources.approve({ registryId: "jobicy", scope })).rejects.toMatchObject({
				code: "BAD_REQUEST",
			});
			await api("ops").sources.approve({ registryId: "jobicy", scope, licenceReference: "Jobicy agreement 2026" });

			// The link reader and the manual entry can't have their terms edited; permitted is not a choice.
			await expect(edit("unreviewed", { registryId: "arbitrary-url" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await expect(edit("permitted" as never)).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await expect(edit("unreviewed", { note: "short" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
		});

		it("adds boards the reader accepts, refuses others, and never shows a setting's value", async () => {
			await addOps();
			await api("ops").sources.addBoard({ adapter: "jobicy", token: "uk", label: "Jobicy UK" });
			await expect(
				api("ops").sources.addBoard({ adapter: "jobicy", token: "usa", label: "Jobicy US" }),
			).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await expect(
				api("ops").sources.addBoard({ adapter: "jobicy", token: "uk", label: "Again" }),
			).rejects.toMatchObject({ code: "CONFLICT" });
			await api("ops").sources.addBoard({ adapter: "jobtech", token: "latest", label: "Sweden" });
			const view = await api("ops").sources.admin({});
			expect(view.sources.find((source) => source.id === "jobicy")?.boards.map((board) => board.token)).toEqual(["uk"]);
			// JobTech's boards land under its registry entry, so the approval and the credit line match.
			expect(view.sources.find((source) => source.id === "jobtech-sweden")?.boards).toHaveLength(1);
			expect(
				(await pool.query("SELECT registry_id FROM job_source WHERE adapter = 'jobtech'")).rows[0].registry_id,
			).toBe("jobtech-sweden");
			const reed = view.sources.find((source) => source.id === "reed");
			expect(reed?.credentials).toEqual([{ name: "REED_API_KEY", set: false }]);
		});

		it("records who added, changed, paused, resumed, stopped and removed a board, by name, in the audit log", async () => {
			await addOps();
			await getDb().delete(tables.operatorAction);
			const { id } = await api("ops").sources.addBoard({ adapter: "jobicy", token: "uk", label: "Jobicy UK" });
			await api("ops").sources.updateBoard({ id, intervalMinutes: 60 });
			await api("ops").sources.setPaused({ id, paused: true });
			await api("ops").sources.setPaused({ id, paused: false });
			await api("ops").sources.retireBoard({ id });
			await api("ops").sources.removeBoard({ id });
			// A refused action records nothing.
			await expect(api("ops").sources.removeBoard({ id })).rejects.toMatchObject({ code: "NOT_FOUND" });
			const rows = (
				await pool.query("SELECT kind, subject, detail, actor_id, actor_name FROM operator_action ORDER BY at")
			).rows;
			expect(rows.map((row) => [row.kind, row.subject, row.detail])).toEqual([
				["board.add", "Jobicy UK (jobicy)", null],
				["board.update", "Jobicy UK (jobicy)", "60"],
				["board.pause", "Jobicy UK (jobicy)", null],
				["board.resume", "Jobicy UK (jobicy)", null],
				["board.retire", "Jobicy UK (jobicy)", "0"],
				["board.remove", "Jobicy UK (jobicy)", null],
			]);
			expect(rows.every((row) => row.actor_id === "ops")).toBe(true);
		});
	});
});
