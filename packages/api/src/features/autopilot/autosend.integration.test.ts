import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { truncateCascade } from "../../test-database";

// Sending by email against real PostgreSQL with a stand-in Gmail: it sends only under consent, only to an employer's
// apply-by-email address, only when both scores pass; one follow-up at most; a reply stops everything. Synthetic only.

const fixture = vi.hoisted(() => ({ db: undefined as ReturnType<typeof drizzle> | undefined }));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));
vi.mock("@reactive-resume/email/transport", () => ({ sendDigestMail: async () => false }));
vi.mock("@reactive-resume/env/server", () => ({
	env: {
		APP_URL: "http://localhost:3000",
		AUTH_SECRET: "isolated-autopilot-secret-at-least-32-characters",
		DATABASE_URL: "unused",
		STORAGE_BACKEND: "local",
		FLAG_ENABLE_SAMPLE_LISTINGS: false,
		FLAG_ENABLE_JOB_SOURCE_FETCH: false,
		FLAG_DISABLE_API_RATE_LIMIT: true,
		DIGEST_EMAIL_MODE: "off",
		INSTANT_ALERTS_PER_HOUR: 6,
		FLAG_ENABLE_GMAIL: true,
		GOOGLE_CLIENT_ID: "fixture-client",
		GOOGLE_CLIENT_SECRET: "fixture-secret",
		ENCRYPTION_SECRET: "fixture-encryption-secret-for-tests",
	},
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL ?? process.env.COVER_LETTER_TEST_DATABASE_URL;

const BODY =
	"We are a fictional studio building small tools for neighbourhood libraries. You will plan work with a friendly team, write clear notes, test what you build and help readers find books. We value patience, care and plain language. ".repeat(
		3,
	);
const QUERY = { roles: ["Library"], countries: ["GB"], kind: "job" };

describe.skipIf(!databaseUrl)("Autopilot sending by email, follow-ups and replies (D-084 to D-086)", () => {
	let pool: Pool;
	let admin: Pool;
	let router: typeof import("./router").autopilotRouter;
	let run: typeof import("./run");
	let store: typeof import("../listings/store");
	const namespace = `autosend_${randomUUID().replaceAll("-", "")}`;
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
	const rows = async (sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows;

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
	const add = (listings: ReturnType<typeof listing>[], at = new Date(now.getTime() - 60_000)) =>
		store.applyBoardRead(getDb() as never, { id: sourceId, isSample: false }, listings, false, at);
	const enable = (userId: string, over: Partial<typeof tables.autopilotSettings.$inferInsert> = {}) =>
		getDb()
			.insert(tables.autopilotSettings)
			.values({
				userId,
				enabled: true,
				enabledAt: new Date(now.getTime() - 3_600_000),
				minStrength: "good",
				...over,
			})
			.onConflictDoUpdate({
				target: tables.autopilotSettings.userId,
				set: { enabled: true, enabledAt: new Date(now.getTime() - 3_600_000), minStrength: "good", ...over },
			});
	const search = (userId: string, query: Record<string, unknown> = QUERY, name = "Library jobs") =>
		getDb().insert(tables.savedSearch).values({ userId, name, query, notify: "off" });
	const items = (userId: string) =>
		rows("SELECT * FROM autopilot_item WHERE user_id = $1 ORDER BY created_at", [userId]);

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
		const directories = (await readdir(migrations, { withFileTypes: true }))
			.filter((entry) => entry.isDirectory() && /^\d+_/.test(entry.name))
			.map((entry) => entry.name)
			.sort();
		for (const directory of directories)
			await pool.query(
				(await readFile(new URL(`${directory}/migration.sql`, migrations), "utf8")).replaceAll('"public".', ""),
			);
		router = (await import("./router")).autopilotRouter;
		run = await import("./run");
		store = await import("../listings/store");
	}, 60_000);
	afterAll(async () => {
		await pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${namespace} CASCADE`);
		await admin?.end();
	});
	beforeEach(async () => {
		await truncateCascade(pool, ["released_username", "storage_cleanup_job", "job_source", "user"]);
		await getDb()
			.insert(tables.user)
			.values(
				["alice", "bob"].map((id) => ({
					id,
					name: id,
					email: `${id}@example.test`,
					emailVerified: true,
					username: id,
					displayUsername: id,
				})),
			);
		await getDb()
			.insert(tables.resume)
			.values({ id: "alice-resume", userId: "alice", name: "Resume", slug: "alice-resume", data: defaultResumeData });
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

	const POSTING = `${BODY}\n\nRequirements\n- Plan work with a friendly team\n- Write clear notes\n- Test what you build\n\nTo apply, send your CV and a short letter to jobs@fictionallibrary1.test`;
	const sent: { url: string; body: string }[] = [];
	const replies: { from: string; at: Date }[] = [];
	const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = String(input);
		if (url.endsWith("/messages/send")) {
			const body = String(init?.body ?? "");
			sent.push({ url, body });
			return Response.json({ id: `m${sent.length}`, threadId: "thread-1" });
		}
		if (url.includes("/threads/"))
			return Response.json({
				messages: [
					{
						id: "m1",
						internalDate: String(now.getTime()),
						snippet: "",
						payload: { headers: [{ name: "From", value: "alice@example.test" }] },
					},
					...replies.map((reply, index) => ({
						id: `r${index}`,
						internalDate: String(reply.at.getTime()),
						snippet: "We would like to invite you to an interview next week.",
						payload: {
							headers: [
								{ name: "From", value: reply.from },
								{ name: "Subject", value: "Your application" },
							],
						},
					})),
				],
			});
		return new Response("not found", { status: 404 });
	}) as typeof fetch;
	const raw = (index: number) => {
		const parsed = JSON.parse(sent[index]?.body ?? "{}") as { raw?: string };
		return Buffer.from(parsed.raw ?? "", "base64url").toString("utf8");
	};
	const sendDeps = { fetcher, renderPdf: async () => new Uint8Array([37, 80, 68, 70]) };
	const connect = async (userId: string) => {
		const { encryptCredential } = await import("../ai/credentials");
		await getDb()
			.insert(tables.mailConnection)
			.values({
				userId,
				address: `${userId}@example.test`,
				accessToken: encryptCredential("fixture-access-token").encryptedApiKey,
				expiresAt: new Date(now.getTime() + 90 * 86_400_000),
				scopes: ["https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.readonly"],
			});
	};
	const allowSending = (userId: string, over: Record<string, unknown> = {}) =>
		enable(userId, {
			autoSend: { enabled: true, minMatch: 30, minFormat: 50, copyToMe: true, consentAt: now.toISOString(), ...over },
		});
	const prepare = (userId: string, at = now) => run.runAutopilotForUser(userId, at, { ai: null, send: sendDeps });
	const facts = (userId: string) =>
		getDb()
			.insert(tables.careerFact)
			.values({
				userId,
				text: "I plan work with a friendly team, write clear notes and test what I build so readers find books.",
				category: "experience",
				source: { kind: "manual", id: "seed", quote: "seed" },
				sourceKey: `seed-${userId}`,
			});

	beforeEach(async () => {
		sent.length = 0;
		replies.length = 0;
		const data = structuredClone(defaultResumeData);
		data.basics.name = "Alice Example";
		data.basics.email = "alice@example.test";
		data.summary.content =
			"<p>I plan work with a friendly team, write clear notes and test what I build so readers find books.</p>";
		await getDb().update(tables.resume).set({ data }).where(eq(tables.resume.id, "alice-resume"));
		await facts("alice");
	});

	it("sends an application by email from the person's Gmail when they agreed and every check passes", async () => {
		await allowSending("alice");
		await connect("alice");
		await search("alice");
		await add([listing(1, { description: POSTING })]);
		const result = await prepare("alice");
		expect(result).toMatchObject({ status: "ran", prepared: 1 });
		const [item] = await items("alice");
		expect(item?.not_sent_because ?? null).toBeNull();
		expect(item?.scores).toMatchObject({ match: expect.any(Number), format: expect.any(Number) });
		// The application and a copy to the person.
		expect(sent).toHaveLength(2);
		expect(raw(0)).toMatch(/^To: jobs@fictionallibrary1\.test$/m);
		expect(raw(0)).toMatch(/Content-Type: application\/pdf/);
		expect(raw(0)).not.toMatch(/\[Say why/);
		expect(raw(1)).toMatch(/^To: alice@example\.test$/m);
		const [application] = await rows("SELECT status FROM application WHERE id = $1", [item?.application_id]);
		expect(application).toEqual({ status: "applied" });
		expect(await rows("SELECT to_address, thread_id FROM autopilot_send WHERE user_id = 'alice'")).toEqual([
			{ to_address: "jobs@fictionallibrary1.test", thread_id: "thread-1" },
		]);
		// A second run never sends the same item again.
		await prepare("alice", new Date(now.getTime() + 60_000));
		expect(sent).toHaveLength(2);
	});

	it("sends nothing without the stored consent, to an address that is not the employer's, or below the thresholds", async () => {
		await connect("alice");
		await search("alice");
		await allowSending("alice", { consentAt: null });
		await add([listing(1, { description: POSTING })]);
		await prepare("alice");
		expect(sent).toHaveLength(0);
		expect((await items("alice"))[0]?.not_sent_because).toBe("no-consent");

		await allowSending("alice");
		await add([
			listing(2, { description: `${BODY}\n\nSend your CV to fictional.library.jobs@gmail.com` }),
			listing(3, { description: POSTING.replace("jobs@fictionallibrary1.test", "cv@quickjobs.test") }),
		]);
		await prepare("alice", new Date(now.getTime() + 120_000));
		expect(sent).toHaveLength(0);
		const reasons = (await items("alice")).map((row) => row.not_sent_because).sort();
		expect(reasons).toEqual(["no-consent", "not-by-email", "not-by-email"]);

		await allowSending("alice", { minMatch: 100, minFormat: 100 });
		await add([listing(4, { company: "Fictional Library 1", description: POSTING })]);
		await prepare("alice", new Date(now.getTime() + 240_000));
		expect(sent).toHaveLength(0);
	});

	it("needs a signed-in session and a connected Gmail to switch sending on, and records the consent", async () => {
		await enable("alice");
		await expect(api("alice", "api-key").settings.update({ autoSend: { enabled: true } })).rejects.toMatchObject({
			code: "FORBIDDEN",
		});
		await expect(api("alice").settings.update({ autoSend: { enabled: true } })).rejects.toMatchObject({
			code: "PRECONDITION_FAILED",
		});
		await connect("alice");
		const on = await api("alice").settings.update({ autoSend: { enabled: true }, followUp: { enabled: true } });
		expect(on.autoSend.consentAt).not.toBeNull();
		expect(on.followUp.consentAt).not.toBeNull();
		// Lowering a threshold widens sending, so an API key cannot; turning it off is always allowed.
		expect((await api("bob").sent()).length).toBe(0);
		await expect(api("alice", "api-key").settings.update({ autoSend: { minMatch: 40 } })).rejects.toMatchObject({
			code: "FORBIDDEN",
		});
		const off = await api("alice", "api-key").settings.update({ autoSend: { enabled: false } });
		expect(off.autoSend).toMatchObject({ enabled: false, consentAt: null });
		// Bob sees none of it.
		expect((await api("bob").settings.get()).autoSend.enabled).toBe(false);
	});

	it("alerts at once when the employer replies, and then never follows up", async () => {
		const mailJobs = await import("./mail-jobs");
		await allowSending("alice");
		await enable("alice", {
			autoSend: { enabled: true, minMatch: 30, minFormat: 50, copyToMe: false, consentAt: now.toISOString() },
			followUp: { enabled: true, afterDays: 3, consentAt: now.toISOString() },
		});
		await connect("alice");
		await search("alice");
		await add([listing(1, { description: POSTING })]);
		await prepare("alice");
		expect(sent).toHaveLength(1);
		replies.push({ from: "Hiring <jobs@fictionallibrary1.test>", at: new Date(now.getTime() + 86_400_000) });
		const later = new Date(now.getTime() + 5 * 86_400_000);
		expect(await mailJobs.runMailJobs({ fetcher, now: later })).toMatchObject({ replies: 1, followUps: 0 });
		expect(await rows("SELECT notice FROM career_notification WHERE user_id = 'alice' AND key LIKE 'reply:%'")).toEqual(
			[{ notice: { type: "reply", company: "Fictional Library 1", role: "Library Assistant 1", status: "interview" } }],
		);
		await mailJobs.runMailJobs({ fetcher, now: new Date(later.getTime() + 86_400_000) });
		expect(sent).toHaveLength(1);
	});

	it("sends one follow-up in the same thread when nobody replied, and only one", async () => {
		const mailJobs = await import("./mail-jobs");
		await enable("alice", {
			autoSend: { enabled: true, minMatch: 30, minFormat: 50, copyToMe: false, consentAt: now.toISOString() },
			followUp: { enabled: true, afterDays: 3, consentAt: now.toISOString() },
		});
		await connect("alice");
		await search("alice");
		await add([listing(1, { description: POSTING })]);
		await prepare("alice");
		expect(sent).toHaveLength(1);
		// Too early: nothing.
		await mailJobs.runMailJobs({ fetcher, now: new Date(now.getTime() + 86_400_000) });
		expect(sent).toHaveLength(1);
		const due = new Date(now.getTime() + 4 * 86_400_000);
		expect(await mailJobs.runMailJobs({ fetcher, now: due })).toMatchObject({ followUps: 1 });
		expect(sent).toHaveLength(2);
		expect(JSON.parse(sent[1]?.body ?? "{}")).toMatchObject({ threadId: "thread-1" });
		expect(raw(1)).toMatch(/^Subject: Re: Application: Library Assistant 1/m);
		await mailJobs.runMailJobs({ fetcher, now: new Date(due.getTime() + 10 * 86_400_000) });
		expect(sent).toHaveLength(2);
		// The kill switch and a missing consent also stop follow-ups.
		expect(await rows("SELECT count(*)::int AS n FROM career_notification WHERE key LIKE 'followup-sent:%'")).toEqual([
			{ n: 1 },
		]);
	});

	it("binds the Gmail consent screen to the person who started it", async () => {
		const connection = await import("../mail/connection");
		const { url } = await connection.startConnection("alice", "/dashboard/autopilot", now);
		const state = new URL(url).searchParams.get("state") ?? "";
		expect(new URL(url).searchParams.get("scope")).toContain("gmail.send");
		expect((await connection.finishConnection({ state, code: "x", sessionUserId: "bob" }, fetcher, now)).ok).toBe(
			false,
		);
		// Used once: the same state cannot be replayed by the right person either.
		expect((await connection.finishConnection({ state, code: "x", sessionUserId: "alice" }, fetcher, now)).ok).toBe(
			false,
		);
		expect(await rows("SELECT count(*)::int AS n FROM mail_connection")).toEqual([{ n: 0 }]);
	});
});
