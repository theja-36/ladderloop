import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { truncateCascade } from "../../test-database";

// Autopilot against real PostgreSQL: it prepares and never submits, every route is owner scoped, and the person's
// limits and kill switch always win. Synthetic people, employers and postings only.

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
	},
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL ?? process.env.COVER_LETTER_TEST_DATABASE_URL;

const BODY =
	"We are a fictional studio building small tools for neighbourhood libraries. You will plan work with a friendly team, write clear notes, test what you build and help readers find books. We value patience, care and plain language. ".repeat(
		3,
	);
const QUERY = { roles: ["Library"], countries: ["GB"], kind: "job" };

describe.skipIf(!databaseUrl)("Autopilot: prepares for review, never submits, owner scoped", () => {
	let pool: Pool;
	let admin: Pool;
	let router: typeof import("./router").autopilotRouter;
	let run: typeof import("./run");
	let settings: typeof import("./settings");
	let store: typeof import("../listings/store");
	const namespace = `autopilot_${randomUUID().replaceAll("-", "")}`;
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
	const go = (userId: string, ai: import("./ai-draft").AiDrafter | null = null, at = now) =>
		run.runAutopilotForUser(userId, at, { ai });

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
		settings = await import("./settings");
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

	it("is off by default and prepares nothing until the person turns it on, from a signed-in session", async () => {
		await search("alice");
		await add([listing(1)]);
		expect(await api("alice").settings.get()).toMatchObject({ enabled: false, maxPerDay: 10, minStrength: "good" });
		expect(await go("alice")).toMatchObject({ status: "skipped", reason: "off", prepared: 0 });
		expect(await items("alice")).toHaveLength(0);
		await expect(api("alice", "api-key").settings.update({ enabled: true })).rejects.toMatchObject({
			code: "FORBIDDEN",
		});
		expect((await api("alice").settings.update({ enabled: true })).enabled).toBe(true);
		// Changing other settings never needs the session; turning on starts from now.
		expect(await api("alice", "api-key").settings.update({ maxPerDay: 3 })).toMatchObject({ maxPerDay: 3 });
	});

	it("lets any credential pause autopilot, but only a signed-in session resume it", async () => {
		await enable("alice");
		expect((await api("alice", "api-key").pause()).paused).toBe(true);
		await expect(api("alice", "api-key").resume()).rejects.toMatchObject({ code: "FORBIDDEN" });
		expect((await api("alice").settings.get()).paused).toBe(true);
		expect((await api("alice").resume()).paused).toBe(false);
	});

	it("prepares a saved application, says why, queues it for review and never submits or approves it", async () => {
		await enable("alice");
		await search("alice");
		await add([listing(1)]);
		const result = await go("alice");
		expect(result).toMatchObject({ status: "ran", prepared: 1, needsInput: 0 });
		const [item] = await api("alice").inbox({});
		expect(item?.state).toBe("ready");
		expect(item?.queueState).toBe("needs-review");
		expect(item?.why.sentence).toMatch(/^Prepared because Library Assistant 1 at Fictional Library 1/);
		expect(item?.why.sentence).toContain("“Library jobs”");
		expect(item?.engine).toBe("local");
		expect(item?.note).toMatch(/without an AI provider|no AI provider|not using an AI/i);
		expect(item?.never.length).toBeGreaterThan(2);

		const [application] = await rows("SELECT * FROM application WHERE user_id = 'alice'");
		expect(application.status).toBe("saved");
		expect(application.source).toMatch(/^Autopilot · /);
		expect(application.intake.origin).toBe("autopilot");
		expect(application.tags).toContain("autopilot");
		expect(application.resume_id).toBe("alice-resume");
		const [queued] = await rows("SELECT * FROM apply_queue_item WHERE user_id = 'alice'");
		expect(queued.approved_at).toBeNull();
		expect(queued.taken_at).toBeNull();
		// No letter exists until a draft is accepted, and nothing left for an employer.
		expect(await rows("SELECT id FROM cover_letter")).toHaveLength(0);
		const [notice] = await rows("SELECT * FROM career_notification WHERE user_id = 'alice'");
		expect(notice.notice).toEqual({ type: "autopilot", count: 1 });
	});

	it("never prepares the same listing twice, however many runs or searches find it", async () => {
		await enable("alice");
		await search("alice", QUERY, "First");
		await search("alice", { roles: ["Assistant"] }, "Second");
		await add([listing(1)]);
		await go("alice");
		await go("alice", null, new Date(now.getTime() + 3_600_000));
		await run.runAutopilot(new Date(now.getTime() + 7_200_000), { ai: null });
		expect(await items("alice")).toHaveLength(1);
		expect(await rows("SELECT id FROM application WHERE user_id = 'alice'")).toHaveLength(1);
		expect((await items("alice"))[0].why.searchNames).toEqual(["First", "Second"]);
	});

	it("skips a posting the person already tracks, has acted on, or that is closed, scam-flagged or a sample", async () => {
		await enable("alice");
		await search("alice");
		await add([
			listing(1),
			listing(2),
			listing(3, { description: `${BODY} Pay a registration fee of 50 pounds to secure your place.` }),
			listing(4),
			listing(5),
		]);
		await getDb().insert(tables.application).values({
			id: "tracked",
			userId: "alice",
			company: "Fictional Library 1",
			role: "Library Assistant 1",
			sourceUrl: "https://jobs.example.test/1",
		});
		await pool.query("UPDATE job_listing SET status = 'closed', closed_at = $1 WHERE external_id = 'ext-2'", [now]);
		const [five] = await rows("SELECT id FROM job_listing WHERE external_id = 'ext-5'");
		await getDb()
			.insert(tables.jobListingState)
			.values({ userId: "alice", listingId: five.id, state: "dismissed", reason: "other" });
		const [sample] = await getDb()
			.insert(tables.jobSource)
			.values({ adapter: "sample", boardToken: "s", label: "Sample", registryId: "sample-listings", isSample: true })
			.returning();
		await store.applyBoardRead(
			getDb() as never,
			{ id: sample?.id ?? "", isSample: true },
			[listing(6)],
			false,
			new Date(now.getTime() - 60_000),
		);

		const result = await go("alice");
		expect(result.prepared).toBe(1);
		const prepared = await rows(
			"SELECT l.external_id FROM autopilot_item i JOIN job_listing l ON l.id = i.listing_id WHERE i.user_id = 'alice'",
		);
		expect(prepared.map((row) => row.external_id)).toEqual(["ext-4"]);
	});

	it("does not prepare listings first seen before it was turned on, and respects strength, kind, country and exclusions", async () => {
		await search("alice");
		await add([listing(1)], new Date(now.getTime() - 2 * 3_600_000));
		await enable("alice");
		expect((await go("alice")).prepared).toBe(0);

		await add([listing(2, { employmentType: "part-time" }), listing(3, { country: "DE" }), listing(4), listing(5)]);
		await enable("alice", {
			kinds: ["full-time"],
			countries: ["GB"],
			excludedEmployers: [{ norm: "fictional library 5", label: "Fictional Library 5" }],
		});
		await go("alice");
		const done = await rows(
			"SELECT l.external_id FROM autopilot_item i JOIN job_listing l ON l.id = i.listing_id WHERE i.user_id = 'alice'",
		);
		expect(done.map((row) => row.external_id)).toEqual(["ext-4"]);

		// Too weak for the minimum: one condition met only, and "strong" asked for.
		await getDb().delete(tables.savedSearch);
		await search("alice", { roles: ["Library"] });
		await add([listing(7)]);
		await enable("alice", {
			kinds: ["full-time", "part-time", "internship", "contract"],
			countries: [],
			minStrength: "strong",
			excludedEmployers: [],
		});
		await go("alice", null, new Date(now.getTime() + 1000));
		expect(await items("alice")).toHaveLength(1);
	});

	it("only prepares employers on a sponsor register when asked", async () => {
		await enable("alice", { onlySponsorRegister: true });
		await search("alice");
		await add([listing(1, { company: "Fictional Library Ltd" }), listing(2, { company: "Nothing Listed Inc" })]);
		const [batch] = await getDb()
			.insert(tables.sponsorRegisterEntry)
			.values({
				market: "GB",
				registerName: "Synthetic register",
				organisation: "Fictional Library Limited",
				organisationNorm: "fictional library",
				organisationTokenKey: "fictional library",
				organisationCompactKey: "fictionallibrary",
				route: "Skilled Worker",
				sourceUrl: "https://example.test/register.csv",
				importBatchId: "batch-1",
			})
			.returning();
		expect(batch).toBeTruthy();
		await go("alice");
		const done = await rows(
			"SELECT l.company FROM autopilot_item i JOIN job_listing l ON l.id = i.listing_id WHERE i.user_id = 'alice'",
		);
		expect(done.map((row) => row.company)).toEqual(["Fictional Library Ltd"]);
	});

	it("stops at the daily limit, across runs, and a scheduled run prepares only a few at once", async () => {
		await enable("alice", { maxPerDay: 4 });
		await search("alice");
		await add([1, 2, 3, 4, 5, 6].map((n) => listing(n)));
		expect((await go("alice")).prepared).toBe(3);
		expect((await go("alice", null, new Date(now.getTime() + 60_000))).prepared).toBe(1);
		expect(await go("alice", null, new Date(now.getTime() + 120_000))).toMatchObject({
			status: "skipped",
			reason: "daily-limit",
		});
		expect(await items("alice")).toHaveLength(4);
		// Next day, the rest.
		expect((await go("alice", null, new Date(now.getTime() + 25 * 3_600_000))).prepared).toBe(2);
	});

	it("keeps to quiet hours", async () => {
		await enable("alice", { quietHours: { enabled: true, start: "09:00", end: "11:00", timezone: "UTC" } });
		await search("alice");
		await add([listing(1)]);
		expect(await go("alice")).toMatchObject({ status: "skipped", reason: "quiet-hours" });
		expect((await go("alice", null, new Date("2026-12-04T11:30:00Z"))).prepared).toBe(1);
	});

	it("the kill switch stops everything at once, including a run that is already going", async () => {
		await enable("alice");
		await search("alice");
		await add([1, 2, 3].map((n) => listing(n)));
		const drafter = {
			available: async () => true,
			draft: async () => {
				await settings.setPaused("alice", true);
				return { letter: null, tailoring: null, limitReached: false, failed: false };
			},
		};
		const result = await go("alice", drafter);
		expect(result.reason).toBe("paused");
		expect(await items("alice")).toHaveLength(1);
		expect(await go("alice", null, new Date(now.getTime() + 60_000))).toMatchObject({
			status: "skipped",
			reason: "paused",
		});
		expect((await run.runAutopilot(new Date(now.getTime() + 3_600_000), { ai: null })).users).toBe(0);
		expect(await items("alice")).toHaveLength(1);
		expect((await api("alice").counts()).paused).toBe(true);
		await api("alice").resume();
		expect((await go("alice", null, new Date(now.getTime() + 7_200_000))).prepared).toBeGreaterThan(0);
	});

	it("asks which resume to use when there is none, and holds the item out of the queue until answered", async () => {
		await enable("bob");
		await search("bob");
		await add([listing(1)]);
		expect(await go("bob")).toMatchObject({ prepared: 0, needsInput: 1 });
		const [item] = await api("bob").inbox({});
		expect(item?.state).toBe("needs-input");
		expect(item?.queueState).toBeNull();
		expect(await rows("SELECT id FROM apply_queue_item")).toHaveLength(0);
		const question = item?.questions.find((entry) => entry.kind === "choose-resume");
		expect(question).toMatchObject({ blocking: true, answered: false });
		await getDb()
			.insert(tables.resume)
			.values({ id: "bob-resume", userId: "bob", name: "R", slug: "bob-r", data: defaultResumeData });
		await expect(
			api("bob").answer({ id: item?.id ?? "", questionId: question?.id ?? "", answer: "alice-resume" }),
		).rejects.toMatchObject({ code: "NOT_FOUND" });
		const answered = await api("bob").answer({
			id: item?.id ?? "",
			questionId: question?.id ?? "",
			answer: "bob-resume",
		});
		expect(answered.state).toBe("ready");
		expect(answered.queueState).toBe("needs-review");
	});

	it("leaves a blank for what only the person can say, and a letter with a blank cannot be accepted", async () => {
		await enable("alice");
		await search("alice");
		await add([listing(1)]);
		await go("alice");
		const [item] = await api("alice").inbox({});
		const letter = item?.proposals.find((proposal) => proposal.kind === "cover-letter");
		expect(letter?.body).toMatch(/\[[^\]]+\]/);
		await expect(
			api("alice").decideProposal({ id: item?.id ?? "", proposalId: letter?.id ?? "", decision: "accept" }),
		).rejects.toMatchObject({ code: "BAD_REQUEST" });
		expect(await rows("SELECT id FROM cover_letter")).toHaveLength(0);

		const question = item?.questions.find((entry) => entry.kind === "letter-reason");
		const after = await api("alice").answer({
			id: item?.id ?? "",
			questionId: question?.id ?? "",
			answer: "I like quiet reading rooms and tidy shelves.",
		});
		const filled = after.proposals.find((proposal) => proposal.id === letter?.id);
		expect(filled?.body).toContain("I like quiet reading rooms and tidy shelves.");
	});

	it("accepts a draft one at a time, writing a linked letter only then, and a second tap writes nothing", async () => {
		await enable("alice");
		await search("alice");
		await add([listing(1)]);
		const drafter = {
			available: async () => true,
			draft: async () => ({
				letter: { text: "Dear team,\n\nI would like to help your readers.\n\nKind regards", aiOperationIds: [] },
				tailoring: null,
				limitReached: false,
				failed: false,
			}),
		};
		await go("alice", drafter);
		const [item] = await api("alice").inbox({});
		expect(item?.engine).toBe("ai");
		expect(item?.note).toMatch(/AI/);
		const letter = item?.proposals.find((proposal) => proposal.kind === "cover-letter");
		expect(letter?.origin).toBe("ai");
		const decided = await api("alice").decideProposal({
			id: item?.id ?? "",
			proposalId: letter?.id ?? "",
			decision: "accept",
		});
		expect(decided.proposals.find((proposal) => proposal.id === letter?.id)?.status).toBe("accepted");
		const letters = await rows("SELECT * FROM cover_letter WHERE user_id = 'alice'");
		expect(letters).toHaveLength(1);
		expect(letters[0].source_application_id).toBe(item?.applicationId);
		await expect(
			api("alice").decideProposal({ id: item?.id ?? "", proposalId: letter?.id ?? "", decision: "accept" }),
		).rejects.toMatchObject({ code: "CONFLICT" });
		expect(await rows("SELECT id FROM cover_letter")).toHaveLength(1);
		// The prepared application is still not approved or sent.
		expect((await rows("SELECT approved_at FROM apply_queue_item"))[0].approved_at).toBeNull();
	});

	it("falls back to local drafting, and says so, when the allowance is reached or the provider fails", async () => {
		await enable("alice");
		await search("alice");
		await add([listing(1), listing(2)]);
		let calls = 0;
		const drafter = {
			available: async () => true,
			draft: async () => {
				calls++;
				return calls === 1
					? { letter: null, tailoring: null, limitReached: true, failed: false }
					: { letter: null, tailoring: null, limitReached: false, failed: true };
			},
		};
		await go("alice", drafter);
		const found = await api("alice").inbox({});
		expect(found).toHaveLength(2);
		for (const item of found) {
			expect(item.engine).toBe("local");
			expect(item.proposals.find((proposal) => proposal.kind === "cover-letter")?.origin).toBe("local");
		}
		expect(new Set(found.map((item) => item.note)).size).toBe(2);
	});

	it("rejection teaches the next run: a stored reason, the listing set aside, and optionally the employer or kind excluded", async () => {
		await enable("alice");
		await search("alice");
		await add([
			listing(1),
			listing(2, { company: "Fictional Library 1" }),
			listing(3, { employmentType: "part-time" }),
			listing(4, { employmentType: "part-time" }),
		]);
		await run.runNow("alice", now, { ai: null });
		const inbox = await api("alice").inbox({});
		const byTitle = (title: string) => inbox.find((item) => item.listing.title === title);
		const one = byTitle("Library Assistant 1");
		expect(one).toBeTruthy();
		await api("alice").dismiss({ id: one?.id ?? "", reason: "employer", exclude: "employer" });
		const [dismissed] = await rows("SELECT * FROM autopilot_item WHERE id = $1", [one?.id]);
		expect(dismissed).toMatchObject({ state: "dismissed", dismiss_reason: "employer" });
		expect((await api("alice").settings.get()).excludedEmployers).toEqual([
			{ norm: "fictional library 1", label: "Fictional Library 1" },
		]);
		// Out of the queue, application in Trash (restorable), listing dismissed in Discover.
		expect(
			await rows("SELECT id FROM apply_queue_item WHERE application_id = $1 AND removed_at IS NULL", [
				one?.applicationId,
			]),
		).toHaveLength(0);
		expect(
			(await rows("SELECT trashed_at FROM application WHERE id = $1", [one?.applicationId]))[0].trashed_at,
		).not.toBeNull();
		expect(
			(await rows("SELECT state, reason FROM job_listing_state WHERE listing_id = $1", [one?.listing.id]))[0],
		).toEqual({ state: "dismissed", reason: "employer" });

		// A new listing from the same employer is no longer prepared.
		await add([listing(5, { company: "Fictional Library 1" }), listing(6)]);
		await go("alice", null, new Date(now.getTime() + 60_000));
		const companies = (await items("alice")).length;
		expect(companies).toBeGreaterThan(0);
		expect(
			await rows(
				"SELECT i.id FROM autopilot_item i JOIN job_listing l ON l.id = i.listing_id WHERE l.external_id IN ('ext-5')",
			),
		).toHaveLength(0);

		const partTime = byTitle("Library Assistant 3");
		await api("alice").dismiss({ id: partTime?.id ?? "", reason: "wrong-level", exclude: "kind" });
		expect((await api("alice").settings.get()).kinds).not.toContain("part-time");
		// Dismissing twice changes nothing.
		await expect(api("alice").dismiss({ id: partTime?.id ?? "", reason: "other" })).resolves.toEqual({
			id: partTime?.id,
		});
	});

	it("reviewNext only reads and counts reflect the inbox; there is no way to approve everything at once", async () => {
		await enable("alice");
		await search("alice");
		await add([1, 2].map((n) => listing(n)));
		await go("alice");
		const next = await api("alice").reviewNext();
		expect(next.remaining).toBe(2);
		expect(next.item?.state).toBe("ready");
		expect(await api("alice").reviewNext()).toEqual(next);
		expect(await api("alice").counts()).toMatchObject({
			enabled: true,
			ready: 2,
			needsInput: 0,
			preparedToday: 2,
			maxPerDay: 10,
			remainingToday: 8,
		});
		expect(await rows("SELECT id FROM apply_queue_item WHERE approved_at IS NOT NULL")).toHaveLength(0);
		expect(Object.keys(router).sort()).toEqual(
			[
				"answer",
				"counts",
				"decideProposal",
				"dismiss",
				"inbox",
				"item",
				"pause",
				"resume",
				"reviewNext",
				"runNow",
				// Applications already sent by email (D-084): a read-only list.
				"sent",
				"settings",
			].sort(),
		);
	});

	it("runNow works once per ten minutes, and only when autopilot is on", async () => {
		expect(await api("alice").runNow()).toMatchObject({ status: "skipped", reason: "off" });
		await enable("alice");
		await search("alice");
		await add([1, 2, 3, 4, 5].map((n) => listing(n)));
		const first = await run.runNow("alice", now, { ai: null });
		expect(first.prepared).toBe(5);
		await expect(run.runNow("alice", new Date(now.getTime() + 5 * 60_000), { ai: null })).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		});
		await expect(run.runNow("alice", new Date(now.getTime() + 11 * 60_000), { ai: null })).resolves.toMatchObject({
			status: "ran",
		});
	});

	it("keeps people apart on every route: nothing of someone else's is readable, changeable or countable", async () => {
		await enable("alice");
		await search("alice");
		await add([listing(1)]);
		await go("alice");
		const [item] = await api("alice").inbox({});
		const id = item?.id ?? "";
		const proposalId = item?.proposals[0]?.id ?? "";
		const questionId = item?.questions[0]?.id ?? "x";
		const bob = api("bob");

		expect(await bob.inbox({})).toEqual([]);
		expect(await bob.reviewNext()).toEqual({ item: null, remaining: 0 });
		expect(await bob.counts()).toMatchObject({ enabled: false, ready: 0, needsInput: 0, preparedToday: 0 });
		await expect(bob.item({ id })).rejects.toMatchObject({ code: "NOT_FOUND" });
		await expect(bob.dismiss({ id, reason: "other", exclude: "employer" })).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
		await expect(bob.decideProposal({ id, proposalId, decision: "accept" })).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
		await expect(bob.answer({ id, questionId, answer: "x" })).rejects.toMatchObject({ code: "NOT_FOUND" });
		// Bob's own settings and kill switch never touch Alice's.
		await bob.pause();
		expect((await api("alice").settings.get()).paused).toBe(false);
		expect(await bob.settings.get()).toMatchObject({ paused: true, excludedEmployers: [] });

		const after = await api("alice").item({ id });
		expect(after.state).toBe(item?.state);
		expect(after.proposals.every((proposal) => proposal.status === "pending")).toBe(true);
		expect((await api("alice").settings.get()).excludedEmployers).toEqual([]);
		expect((await rows("SELECT trashed_at FROM application WHERE user_id = 'alice'"))[0].trashed_at).toBeNull();
	});

	it("people are prepared for independently by the scheduled pass, each with their own limits", async () => {
		await enable("alice", { maxPerDay: 1 });
		await enable("bob");
		await getDb()
			.insert(tables.resume)
			.values({ id: "bob-resume", userId: "bob", name: "R", slug: "bob-r", data: defaultResumeData });
		await search("alice");
		await search("bob", { roles: ["Assistant"] });
		await add([1, 2].map((n) => listing(n)));
		const result = await run.runAutopilot(now, { ai: null });
		expect(result.users).toBe(2);
		expect(await items("alice")).toHaveLength(1);
		expect(await items("bob")).toHaveLength(2);
		// A second pass inside ten minutes does nothing.
		expect((await run.runAutopilot(new Date(now.getTime() + 60_000), { ai: null })).users).toBe(0);
	});
});
