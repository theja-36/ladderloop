import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, readdir as listMigrations, readFile as readMigration } from "node:fs/promises";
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
	cap: 6,
	outbox: "",
}));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));
vi.mock("@reactive-resume/email/transport", () => ({ sendDigestMail: async () => false }));
vi.mock("@reactive-resume/env/server", () => ({
	env: {
		APP_URL: "http://localhost:3000",
		AUTH_SECRET: "isolated-alerts-secret-at-least-32-characters-long",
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
		get INSTANT_ALERTS_PER_HOUR() {
			return fixture.cap;
		},
	},
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL ?? process.env.COVER_LETTER_TEST_DATABASE_URL;

const BODY =
	"We are a fictional studio building small tools for neighbourhood libraries. You will plan work with a friendly team, write clear notes, test what you build and help readers find books. We value patience, care and plain language. ".repeat(
		3,
	);

describe.skipIf(!databaseUrl)("Instant alerts: one per run, capped, safe and private", () => {
	let pool: Pool;
	let admin: Pool;
	let router: typeof import("./router").listingsRouter;
	let store: typeof import("./store");
	let alerts: typeof import("./alerts");
	let digest: typeof import("./digest");
	const namespace = `alerts_${randomUUID().replaceAll("-", "")}`;
	const now = new Date("2026-12-04T10:00:00Z");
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
	const messages = async () =>
		Promise.all(
			(await outboxFiles()).map(async (file) => JSON.parse(await readFile(join(fixture.outbox, file), "utf8"))),
		);
	const notices = async (userId: string) =>
		(await pool.query("SELECT * FROM career_notification WHERE user_id = $1 ORDER BY created_at", [userId])).rows;

	let sourceId = "";
	const listing = (n: number, over: Record<string, unknown> = {}) => ({
		externalId: `ext-${n}`,
		title: `Library Assistant ${n}`,
		company: `Fictional Library ${n}`,
		kind: "job" as const,
		country: "GB",
		city: "Leeds",
		locations: ["Leeds"],
		arrangement: "onsite" as const,
		employmentType: "full-time" as const,
		team: null,
		description: BODY,
		skills: [],
		salary: { min: 30000, max: 34000, currency: "GBP", period: "year" as const },
		postedAt: now.toISOString(),
		deadline: null,
		internship: null,
		listingUrl: `https://jobs.example.test/${n}`,
		applyUrl: null,
		sponsorship: [],
		applicantCount: null,
		...over,
	});
	const add = async (listings: ReturnType<typeof listing>[], at = now) => {
		await store.applyBoardRead(getDb() as never, { id: sourceId, isSample: false }, listings, false, at);
	};
	const instant = (userId: string, name = "Mine", since = new Date(now.getTime() - 3_600_000)) =>
		getDb()
			.insert(tables.savedSearch)
			.values({ userId, name, query: {}, notify: "instant", instantSince: since, createdAt: since });
	const optIn = (userId: string) => api(userId).emailPreference.set({ enabled: true });

	beforeAll(async () => {
		fixture.outbox = await mkdtemp(join(tmpdir(), "lol-alerts-"));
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
		for (const name of (await listMigrations(migrations)).filter((entry) => /^\d+_/.test(entry)).sort())
			await pool.query(
				(await readMigration(new URL(`${name}/migration.sql`, migrations), "utf8")).replaceAll('"public".', ""),
			);
		router = (await import("./router")).listingsRouter;
		store = await import("./store");
		alerts = await import("./alerts");
		digest = await import("./digest");
	}, 60_000);
	afterAll(async () => {
		await pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${namespace} CASCADE`);
		await admin?.end();
		await rm(fixture.outbox, { recursive: true, force: true });
	});
	beforeEach(async () => {
		fixture.mode = "outbox";
		fixture.cap = 6;
		for (const name of await readdir(fixture.outbox)) await rm(join(fixture.outbox, name), { force: true });
		for (const table of [
			"listing_alert",
			"listing_email_delivery",
			"listing_email_preference",
			"career_notification",
			"saved_search",
			"job_listing_state",
			"employer_preference",
		])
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
		const [source] = await getDb()
			.insert(tables.jobSource)
			.values({
				adapter: "greenhouse",
				boardToken: "fictional",
				label: "Fictional board",
				registryId: "greenhouse-board",
			})
			.returning();
		sourceId = source?.id ?? "";
	});

	it("sends one short message and one in-app notice for new matches, with no private data in the subject", async () => {
		await optIn("alice");
		await instant("alice", "Library jobs in Leeds");
		await add([listing(1), listing(2)]);
		const result = await alerts.runInstantAlerts(now, { runId: "run1" });
		expect(result).toMatchObject({ users: 1, alerted: 2, emailed: 1, capped: 0 });

		const [message] = await messages();
		expect(message.to).toBe("alice@example.test");
		expect(message.subject).toBe("LadderLoop: 2 new matches for you");
		for (const secret of ["Library", "Leeds", "Fictional", "alice"]) expect(message.subject).not.toContain(secret);
		expect(message.text).toContain("Library Assistant 1");
		expect(message.text).toContain("Stop these emails now: http://localhost:3000/api/digest/unsubscribe?u=alice&t=");
		expect(message.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
		expect(message.text).toContain("not a promise of an interview or a job");
		const [notice] = await notices("alice");
		expect(notice.notice).toEqual({ type: "listings", count: 2, name: "Library jobs in Leeds" });
	});

	it("sends one message per person per run however many searches and listings match, and a listing alerts once", async () => {
		await optIn("alice");
		await instant("alice", "First");
		await instant("alice", "Second");
		await add([listing(1), listing(2), listing(3)]);
		await alerts.runInstantAlerts(now, { runId: "run1" });
		expect(await outboxFiles()).toHaveLength(1);
		expect((await messages())[0].text.match(/^- /gm)).toHaveLength(3);
		expect((await notices("alice"))[0].notice).toMatchObject({ count: 3, name: "First, Second" });

		// The same listings on the next run, and a retried run, alert nobody again.
		expect(await alerts.runInstantAlerts(new Date(now.getTime() + 60_000), { runId: "run2" })).toMatchObject({
			alerted: 0,
		});
		expect(await alerts.runInstantAlerts(now, { runId: "run1" })).toMatchObject({ alerted: 0 });
		expect(await outboxFiles()).toHaveLength(1);

		await add([listing(4)], new Date(now.getTime() + 120_000));
		await alerts.runInstantAlerts(new Date(now.getTime() + 120_000), { runId: "run3" });
		expect(await outboxFiles()).toHaveLength(2);
		expect((await pool.query("SELECT count(*)::int AS n FROM listing_alert")).rows[0].n).toBe(4);
	});

	it("does not alert for listings first seen before the person turned instant on", async () => {
		await optIn("alice");
		await add([listing(1)], new Date(now.getTime() - 2 * 3_600_000));
		await instant("alice", "Mine", new Date(now.getTime() - 3_600_000));
		expect(await alerts.runInstantAlerts(now, { runId: "r" })).toMatchObject({ alerted: 0 });
		expect(await outboxFiles()).toHaveLength(0);
	});

	it("never alerts for closed listings, strong scam signs or sample listings", async () => {
		await optIn("alice");
		await instant("alice");
		await add([
			listing(1, { description: `${BODY} Pay a registration fee of 50 pounds to secure your place.` }),
			listing(2),
		]);
		// Closed after being seen: it stays out of the alert.
		await pool.query("UPDATE job_listing SET status = 'closed', closed_at = $1 WHERE external_id = 'ext-2'", [now]);
		await add([listing(3)]);
		await getDb()
			.insert(tables.jobSource)
			.values({ adapter: "sample", boardToken: "s", label: "Sample", registryId: "sample-listings", isSample: true });
		const result = await alerts.runInstantAlerts(now, { runId: "r" });
		expect(result.alerted).toBe(1);
		const [message] = await messages();
		expect(message.text).toContain("Library Assistant 3");
		expect(message.text).not.toContain("Library Assistant 1");
		expect(message.text).not.toContain("Library Assistant 2");
		// The scam-flagged listing is not recorded as alerted either: it is simply never alerted.
		const alerted = (await pool.query("SELECT listing_id FROM listing_alert")).rows;
		expect(alerted).toHaveLength(1);
	});

	it("caps alert email per person per hour, still writes the in-app notice, and sends again an hour later", async () => {
		fixture.cap = 2;
		await optIn("alice");
		await instant("alice");
		for (let n = 1; n <= 3; n++) {
			const at = new Date(now.getTime() + n * 60_000);
			await add([listing(n)], at);
			await alerts.runInstantAlerts(at, { runId: `run${n}` });
		}
		expect(await outboxFiles()).toHaveLength(2);
		expect((await notices("alice")).filter((row) => row.key.startsWith("instant:"))).toHaveLength(3);
		const later = new Date(now.getTime() + 70 * 60_000);
		await add([listing(9)], later);
		const result = await alerts.runInstantAlerts(later, { runId: "run9" });
		expect(result.emailed).toBe(1);
		expect(await outboxFiles()).toHaveLength(3);
	});

	it("an hourly cap of 0 turns alert email off", async () => {
		fixture.cap = 0;
		await optIn("alice");
		await instant("alice");
		await add([listing(1)]);
		const result = await alerts.runInstantAlerts(now, { runId: "r" });
		expect(result).toMatchObject({ alerted: 1, emailed: 0 });
		expect(await outboxFiles()).toHaveLength(0);
	});

	it("emails only people who turned email on with a verified address, and never when delivery is off", async () => {
		await instant("alice");
		await instant("bob");
		await instant("unverified");
		await optIn("bob");
		await add([listing(1)]);
		await alerts.runInstantAlerts(now, { runId: "r1" });
		const sent = await messages();
		expect(sent.map((message) => message.to)).toEqual(["bob@example.test"]);
		// Everyone still gets the in-app notice.
		for (const id of ["alice", "bob", "unverified"]) expect(await notices(id)).toHaveLength(1);

		fixture.mode = "off";
		await add([listing(2)], new Date(now.getTime() + 60_000));
		await alerts.runInstantAlerts(new Date(now.getTime() + 60_000), { runId: "r2" });
		expect(await outboxFiles()).toHaveLength(1);
	});

	it("the one-click unsubscribe link stops the email but not the in-app notice", async () => {
		const mail = await import("./digest-email");
		await optIn("alice");
		await instant("alice");
		expect(await mail.unsubscribeFromLink("alice", mail.unsubscribeToken("alice"))).toBe(true);
		await add([listing(1)]);
		const result = await alerts.runInstantAlerts(now, { runId: "r" });
		expect(result).toMatchObject({ alerted: 1, emailed: 0 });
		expect(await outboxFiles()).toHaveLength(0);
		expect(await notices("alice")).toHaveLength(1);
	});

	it("keeps people apart: each alert lists only matches of that person's own searches and respects their own choices", async () => {
		await optIn("alice");
		await optIn("bob");
		await instant("alice", "Alice only", new Date(now.getTime() - 3_600_000));
		await getDb()
			.insert(tables.savedSearch)
			.values({
				userId: "bob",
				name: "Bob only",
				query: { roles: ["no such role anywhere"] },
				notify: "instant",
				instantSince: new Date(now.getTime() - 3_600_000),
			});
		await add([listing(1)]);
		await alerts.runInstantAlerts(now, { runId: "r" });
		const sent = await messages();
		expect(sent).toHaveLength(1);
		expect(sent[0].to).toBe("alice@example.test");
		expect(sent[0].text).not.toContain("Bob only");
		expect(await notices("bob")).toHaveLength(0);

		// A listing bob dismissed never alerts bob.
		await getDb()
			.insert(tables.savedSearch)
			.values({
				userId: "bob",
				name: "Bob everything",
				query: {},
				notify: "instant",
				instantSince: new Date(now.getTime() - 3_600_000),
			});
		const [row] = (await pool.query("SELECT id FROM job_listing LIMIT 1")).rows;
		await api("bob").setState({ id: row.id, state: "dismissed", reason: "pay" });
		await alerts.runInstantAlerts(new Date(now.getTime() + 60_000), { runId: "r2" });
		expect(await notices("bob")).toHaveLength(0);
	});

	it("choosing instant through the route starts from now, belongs to its owner, and the digest leaves instant searches alone", async () => {
		const created = await api("alice").savedSearches.create({ name: "Mine", query: {}, notify: "off" });
		await expect(api("bob").savedSearches.update({ id: created.id, notify: "instant" })).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
		const before = (await pool.query("SELECT notify, instant_since FROM saved_search WHERE id = $1", [created.id]))
			.rows[0];
		expect(before).toMatchObject({ notify: "off", instant_since: null });

		await api("alice").savedSearches.update({ id: created.id, notify: "instant" });
		const after = (await pool.query("SELECT notify, instant_since FROM saved_search WHERE id = $1", [created.id]))
			.rows[0];
		expect(after.notify).toBe("instant");
		expect(after.instant_since).toBeInstanceOf(Date);
		expect((await api("alice").savedSearches.list({}))[0]?.notify).toBe("instant");

		// The daily digest does not pick up an instant search.
		await add([listing(1)]);
		expect(await digest.runSavedSearchDigests(new Date(Date.now() + 3 * 86_400_000))).toEqual({
			checked: 0,
			notified: 0,
		});
	});

	it("hands the count and link to the push channel, and sends nothing to a person with no device", async () => {
		expect(alerts.alertPushChannel?.name).toBe("push");
		expect(await alerts.alertPushChannel?.send("alice", { title: "", body: "", url: "/", count: 1 })).toBe(false);
		await instant("alice", "Mine");
		await add([listing(1)]);
		const sent: unknown[] = [];
		await alerts.runInstantAlerts(now, {
			runId: "r",
			push: {
				name: "push",
				send: async (userId, alert) => {
					sent.push({ userId, alert });
					return true;
				},
			},
		});
		expect(sent).toEqual([
			{ userId: "alice", alert: { title: "1 new match", body: "From Mine", url: "/dashboard/discover", count: 1 } },
		]);
	});
});
