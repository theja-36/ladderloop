import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
const listMigrations = readdir;
const readMigration = readFile;
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";

const fixture = vi.hoisted(() => ({
	db: undefined as ReturnType<typeof drizzle> | undefined,
	mode: "outbox" as "off" | "outbox" | "smtp",
	outbox: "",
	smtpSent: [] as unknown[],
}));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));
vi.mock("@reactive-resume/email/transport", () => ({
	// No SMTP account is configured in this suite: the real transport answers false in that case.
	sendDigestMail: async (message: unknown) => {
		fixture.smtpSent.push(message);
		return false;
	},
}));
vi.mock("@reactive-resume/env/server", () => ({
	env: {
		APP_URL: "http://localhost:3000",
		AUTH_SECRET: "isolated-digest-secret-at-least-32-characters-long",
		DATABASE_URL: "unused",
		STORAGE_BACKEND: "local",
		FLAG_ENABLE_SAMPLE_LISTINGS: false,
		FLAG_ENABLE_JOB_SOURCE_FETCH: false,
		FLAG_DISABLE_API_RATE_LIMIT: true,
		get DIGEST_EMAIL_MODE() {
			return fixture.mode;
		},
		get DIGEST_EMAIL_OUTBOX_DIR() {
			return fixture.outbox;
		},
	},
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL ?? process.env.COVER_LETTER_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("Digest email: opt-in, one per day, retries, unsubscribe and isolation", () => {
	let pool: Pool;
	let admin: Pool;
	let router: typeof import("./router").listingsRouter;
	let store: typeof import("./store");
	let digest: typeof import("./digest");
	let mail: typeof import("./digest-email");
	const namespace = `digest_${randomUUID().replaceAll("-", "")}`;
	const now = new Date("2026-11-10T09:00:00Z");
	const twoDaysAgo = new Date(now.getTime() - 2 * 86_400_000);
	const getDb = () => {
		if (!fixture.db) throw new Error("Fixture unavailable");
		return fixture.db;
	};
	const api = (userId: string, method = "session") =>
		createRouterClient(router, {
			context: {
				locale: "en-US",
				reqHeaders: new Headers(),
				authentication: { user: { id: userId }, method, permissions: ["read", "write", "delete"] },
			} as never,
		});
	const outboxFiles = async () =>
		(await readdir(fixture.outbox).catch(() => [])).filter((name) => name.endsWith(".json"));
	const deliveries = async () => (await pool.query("SELECT * FROM listing_email_delivery ORDER BY created_at")).rows;

	const addLiveListings = async (label = "Fictional board", token = "fictional") => {
		const { buildSampleListings } = await import("./sample-data");
		const listings = buildSampleListings(now)
			.filter((entry) => !entry.closed)
			.slice(0, 3)
			.map((entry) => entry.listing);
		const [source] = await getDb()
			.insert(tables.jobSource)
			.values({ adapter: "greenhouse", boardToken: token, label, registryId: "greenhouse-board" })
			.returning();
		if (!source) throw new Error("source");
		await store.applyBoardRead(
			getDb() as never,
			{ id: source.id, isSample: false },
			listings.map((listing) => ({ ...listing, externalId: `${token}-${listing.externalId}` })),
			true,
			new Date(now.getTime() - 3600_000),
		);
		return listings;
	};
	const search = (userId: string, name = "Active") =>
		getDb().insert(tables.savedSearch).values({ userId, name, query: {}, notify: "daily", lastRunAt: twoDaysAgo });
	const optIn = (userId: string) => api(userId).emailPreference.set({ enabled: true });

	beforeAll(async () => {
		fixture.outbox = await mkdtemp(join(tmpdir(), "lol-digest-"));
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
		for (const name of (await listMigrations(migrations)).filter((entry) => /^\d+_/.test(entry)).sort()) {
			await pool.query(
				(await readMigration(new URL(`${name}/migration.sql`, migrations), "utf8")).replaceAll('"public".', ""),
			);
		}
		router = (await import("./router")).listingsRouter;
		store = await import("./store");
		digest = await import("./digest");
		mail = await import("./digest-email");
	}, 60_000);
	afterAll(async () => {
		await pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${namespace} CASCADE`);
		await admin?.end();
		await rm(fixture.outbox, { recursive: true, force: true });
	});
	beforeEach(async () => {
		fixture.mode = "outbox";
		fixture.smtpSent = [];
		for (const name of await readdir(fixture.outbox)) await rm(join(fixture.outbox, name), { force: true });
		for (const table of ["listing_email_delivery", "listing_email_preference", "career_notification", "saved_search"])
			await pool.query(`DELETE FROM ${table}`);
		await getDb().delete(tables.jobListing);
		await getDb().delete(tables.jobSource);
		await getDb().delete(tables.user);
		await getDb().delete(tables.releasedUsername);
		await getDb()
			.insert(tables.user)
			.values(
				[
					["alice", true],
					["bob", true],
					["unverified", false],
				].map(([id, verified]) => ({
					id: id as string,
					name: id as string,
					email: `${id}@example.test`,
					emailVerified: verified as boolean,
					username: id as string,
					displayUsername: id as string,
				})),
			);
	});

	it("is off by default, needs a verified address, and can be turned off again", async () => {
		expect(await api("alice").emailPreference.get({})).toMatchObject({
			enabled: false,
			mode: "outbox",
			emailVerified: true,
		});
		await expect(optIn("unverified")).rejects.toMatchObject({ code: "BAD_REQUEST" });
		expect((await optIn("alice")).enabled).toBe(true);
		const off = await api("alice").emailPreference.set({ enabled: false });
		expect(off).toMatchObject({ enabled: false, disabledReason: "user" });
	});

	it("sends nothing when the mode is off, but the in-app notice is still written", async () => {
		await addLiveListings();
		await optIn("alice");
		await search("alice");
		fixture.mode = "off";
		await digest.runSavedSearchDigests(now);
		expect(await deliveries()).toHaveLength(0);
		expect((await pool.query("SELECT count(*)::int AS n FROM career_notification")).rows[0].n).toBe(1);
	});

	it("writes one local message for an opted-in person with live matches, carrying a working unsubscribe link", async () => {
		const listings = await addLiveListings();
		await optIn("alice");
		await search("alice");
		await digest.runSavedSearchDigests(now);

		const rows = await deliveries();
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			user_id: "alice",
			status: "sent",
			transport: "outbox",
			attempts: 1,
			message: null,
		});
		const [file] = await outboxFiles();
		const message = JSON.parse(await readFile(join(fixture.outbox, file as string), "utf8"));
		expect(message.to).toBe("alice@example.test");
		expect(message.subject).toContain("new listing");
		expect(message.text).toContain(listings[0]?.title);
		expect(message.text).toContain("Stop these emails now: http://localhost:3000/api/digest/unsubscribe?u=alice&t=");
		expect(message.headers["List-Unsubscribe"]).toMatch(
			/^<http:\/\/localhost:3000\/api\/digest\/unsubscribe\?u=alice&t=/,
		);
		expect(message.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
		// Honest wording: no outcome promise.
		expect(message.text).toContain("not a promise of an interview or a job");
	});

	it("sends one message per person per day however often the worker runs, and never to people who did not opt in", async () => {
		await addLiveListings();
		await optIn("alice");
		await search("alice");
		await search("bob", "Bob's search"); // bob never opted in
		await search("unverified", "Unverified"); // no preference at all
		await digest.runSavedSearchDigests(now);
		expect(await outboxFiles()).toHaveLength(1);

		// A second queue and delivery the same day (a retried tick, a second worker) creates and sends nothing more.
		expect(await mail.queueDigestEmail("alice", [{ searchName: "x", total: 1, items: [] }], now)).toBe(false);
		expect(await mail.deliverPendingDigests(now, mail.outboxTransport(fixture.outbox))).toEqual({
			sent: 0,
			failed: 0,
			skipped: 0,
		});
		expect(await deliveries()).toHaveLength(1);
		// Two in-app notices for the two people with searches that matched, one email.
		expect((await pool.query("SELECT count(*)::int AS n FROM career_notification")).rows[0].n).toBe(3);
	});

	it("keeps each person's digest to their own searches", async () => {
		await addLiveListings();
		await optIn("alice");
		await optIn("bob");
		await search("alice", "Alice only search");
		await search("bob", "Bob only search");
		await digest.runSavedSearchDigests(now);
		const messages = await Promise.all(
			(await outboxFiles()).map(async (file) => JSON.parse(await readFile(join(fixture.outbox, file), "utf8"))),
		);
		expect(messages).toHaveLength(2);
		const alice = messages.find((message) => message.to === "alice@example.test");
		const bob = messages.find((message) => message.to === "bob@example.test");
		expect(alice.text).toContain("Alice only search");
		expect(alice.text).not.toContain("Bob only search");
		expect(bob.text).toContain("Bob only search");
		expect(bob.text).not.toContain("Alice only search");
	});

	it("never emails sample listings", async () => {
		const { buildSampleListings } = await import("./sample-data");
		const [source] = await getDb()
			.insert(tables.jobSource)
			.values({ adapter: "sample", boardToken: "d1", label: "Sample", registryId: "sample-listings", isSample: true })
			.returning();
		if (!source) throw new Error("source");
		await store.applyBoardRead(
			getDb() as never,
			{ id: source.id, isSample: true },
			buildSampleListings(now)
				.filter((entry) => !entry.closed)
				.slice(0, 3)
				.map((entry) => entry.listing),
			true,
			new Date(now.getTime() - 3600_000),
		);
		await optIn("alice");
		await search("alice");
		await digest.runSavedSearchDigests(now);
		expect(await deliveries()).toHaveLength(0);
	});

	it("retries a failed delivery at most three times, ten minutes apart, and keeps the message only until it is sent", async () => {
		await addLiveListings();
		await optIn("alice");
		let calls = 0;
		const flaky = {
			name: "outbox" as const,
			send: vi.fn(async () => {
				calls++;
				throw new Error("connection refused for alice@example.test");
			}),
		};
		expect(await mail.queueDigestEmail("alice", [{ searchName: "Active", total: 2, items: [] }], now)).toBe(true);

		expect(await mail.deliverPendingDigests(now, flaky)).toMatchObject({ failed: 1 });
		let [row] = await deliveries();
		expect(row).toMatchObject({ status: "pending", attempts: 1 });
		expect(row.message).not.toBeNull();
		// Too soon: not tried again.
		await mail.deliverPendingDigests(new Date(now.getTime() + 60_000), flaky);
		expect(calls).toBe(1);
		// Later attempts; the third failure gives up and clears the stored message.
		await mail.deliverPendingDigests(new Date(now.getTime() + 11 * 60_000), flaky);
		await mail.deliverPendingDigests(new Date(now.getTime() + 22 * 60_000), flaky);
		expect(calls).toBe(3);
		[row] = await deliveries();
		expect(row).toMatchObject({ status: "gave-up", attempts: 3, reason: "delivery-failed", message: null });
		await mail.deliverPendingDigests(new Date(now.getTime() + 40 * 60_000), flaky);
		expect(calls).toBe(3);
	});

	it("recovers when a later attempt succeeds, and never logs the address or error text", async () => {
		await addLiveListings();
		await optIn("alice");
		const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
		const spyInfo = vi.spyOn(console, "info").mockImplementation(() => undefined);
		let fail = true;
		const transport = {
			name: "outbox" as const,
			send: async () => {
				if (fail) throw new Error("secret smtp detail alice@example.test");
				return true;
			},
		};
		await mail.queueDigestEmail("alice", [{ searchName: "Active", total: 1, items: [] }], now);
		await mail.deliverPendingDigests(now, transport);
		fail = false;
		expect(await mail.deliverPendingDigests(new Date(now.getTime() + 11 * 60_000), transport)).toMatchObject({
			sent: 1,
		});
		const [row] = await deliveries();
		expect(row).toMatchObject({ status: "sent", attempts: 2, message: null });
		expect(JSON.stringify([...spy.mock.calls, ...spyInfo.mock.calls])).not.toContain("alice@example.test");
		spy.mockRestore();
		spyInfo.mockRestore();
	});

	it("skips, rather than sends, with no transport, an unconfigured SMTP account, or an opt-out before delivery", async () => {
		await addLiveListings();
		await optIn("alice");
		await mail.queueDigestEmail("alice", [{ searchName: "Active", total: 1, items: [] }], now);
		expect(await mail.deliverPendingDigests(now, null)).toMatchObject({ skipped: 1 });
		expect((await deliveries())[0]).toMatchObject({ status: "skipped", reason: "no-transport", message: null });

		// smtp mode without an SMTP account: the transport reports it has nothing to send with.
		await pool.query("DELETE FROM listing_email_delivery");
		fixture.mode = "smtp";
		await mail.queueDigestEmail("alice", [{ searchName: "Active", total: 1, items: [] }], now);
		expect(await mail.deliverPendingDigests(now)).toMatchObject({ skipped: 1 });
		expect((await deliveries())[0]).toMatchObject({
			status: "skipped",
			reason: "transport-not-configured",
			transport: "smtp",
		});

		// Opting out between queueing and delivery stops the message.
		await pool.query("DELETE FROM listing_email_delivery");
		fixture.mode = "outbox";
		await mail.queueDigestEmail("alice", [{ searchName: "Active", total: 1, items: [] }], now);
		await api("alice").emailPreference.set({ enabled: false });
		expect(await mail.deliverPendingDigests(now, mail.outboxTransport(fixture.outbox))).toMatchObject({ skipped: 1 });
		expect(await outboxFiles()).toHaveLength(0);
	});

	it("unsubscribes from the signed link, refuses a forged one, and stops a message already waiting", async () => {
		await addLiveListings();
		await optIn("alice");
		await optIn("bob");
		await mail.queueDigestEmail("alice", [{ searchName: "Active", total: 1, items: [] }], now);
		const token = mail.unsubscribeToken("alice");
		// A token for one account does not work for another, and a made-up token fails.
		expect(await mail.unsubscribeFromLink("bob", token)).toBe(false);
		expect(await mail.unsubscribeFromLink("alice", "forged")).toBe(false);
		expect((await api("bob").emailPreference.get({})).enabled).toBe(true);

		expect(await mail.unsubscribeFromLink("alice", token)).toBe(true);
		expect(await api("alice").emailPreference.get({})).toMatchObject({
			enabled: false,
			disabledReason: "unsubscribe-link",
		});
		// Doing it again is harmless, and an unknown account looks the same as a known one.
		expect(await mail.unsubscribeFromLink("alice", token)).toBe(true);
		expect(await mail.unsubscribeFromLink("nobody", mail.unsubscribeToken("nobody"))).toBe(true);
		// The queued message is not sent after the person unsubscribed.
		expect(await mail.deliverPendingDigests(now, mail.outboxTransport(fixture.outbox))).toMatchObject({
			skipped: 1,
			sent: 0,
		});
		expect(await outboxFiles()).toHaveLength(0);
	});

	it("stops mail for an account whose address is no longer verified", async () => {
		await addLiveListings();
		await optIn("alice");
		await mail.queueDigestEmail("alice", [{ searchName: "Active", total: 1, items: [] }], now);
		await pool.query(`UPDATE "user" SET email_verified = false WHERE id = 'alice'`);
		expect(await mail.deliverPendingDigests(now, mail.outboxTransport(fixture.outbox))).toMatchObject({ skipped: 1 });
		expect(await outboxFiles()).toHaveLength(0);
	});
});
