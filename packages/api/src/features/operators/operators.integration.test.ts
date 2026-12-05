import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";

const fixture = vi.hoisted(() => ({ db: undefined as ReturnType<typeof drizzle> | undefined }));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));
vi.mock("@reactive-resume/env/server", () => ({
	env: {
		APP_URL: "http://localhost:3000",
		AUTH_SECRET: "isolated-operators-secret-at-least-32-characters-long",
		DATABASE_URL: "unused",
		STORAGE_BACKEND: "local",
		FLAG_ENABLE_SAMPLE_LISTINGS: false,
		FLAG_ENABLE_JOB_SOURCE_FETCH: false,
		FLAG_DISABLE_API_RATE_LIMIT: true,
		DIGEST_EMAIL_MODE: "off",
	},
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL ?? process.env.COVER_LETTER_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("Operators: who holds the admin role, and every change to it", () => {
	let pool: Pool;
	let admin: Pool;
	let router: typeof import("./router").operatorsRouter;
	const namespace = `operators_${randomUUID().replaceAll("-", "")}`;
	const getDb = () => {
		if (!fixture.db) throw new Error("Fixture unavailable");
		return fixture.db;
	};
	const api = (userId: string, method: "session" | "apiKey" = "session") =>
		createRouterClient(router, {
			context: {
				locale: "en-GB",
				reqHeaders: new Headers(),
				authentication: { user: { id: userId }, method, permissions: ["read", "write", "delete"] },
			} as never,
		});
	const role = async (id: string) => (await pool.query('SELECT role FROM "user" WHERE id = $1', [id])).rows[0]?.role;
	const reason = "Runs the UK job sources from January";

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
		for (const name of (await readdir(migrations)).filter((entry) => /^\d+_/.test(entry)).sort())
			await pool.query(
				(await readFile(new URL(`${name}/migration.sql`, migrations), "utf8")).replaceAll('"public".', ""),
			);
		router = (await import("./router")).operatorsRouter;
	}, 60_000);
	afterAll(async () => {
		await pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${namespace} CASCADE`);
		await admin?.end();
	});
	beforeEach(async () => {
		await getDb().delete(tables.operatorRoleChange);
		await getDb().delete(tables.accountBanChange);
		await getDb().delete(tables.operatorAction);
		await getDb().delete(tables.jobSourceApproval);
		await getDb().delete(tables.jobSourceTerms);
		await getDb().delete(tables.sponsorRegisterImport);
		await getDb().delete(tables.user);
		await getDb().delete(tables.releasedUsername);
		await getDb()
			.insert(tables.user)
			.values([
				{
					id: "ops",
					name: "Ops Person",
					email: "ops@example.test",
					emailVerified: true,
					username: "ops",
					displayUsername: "ops",
					role: "admin",
				},
				{
					id: "alice",
					name: "Alice Fixture",
					email: "Alice@Example.test",
					emailVerified: true,
					username: "alice",
					displayUsername: "alice",
				},
				{
					id: "bob",
					name: "Bob Fixture",
					email: "bob@example.test",
					emailVerified: false,
					username: "bob",
					displayUsername: "bob",
				},
			]);
	});

	it("refuses everything to an ordinary account and to an API key, and changes nothing", async () => {
		await expect(api("alice").view({})).rejects.toMatchObject({ code: "FORBIDDEN" });
		await expect(api("alice").find({ query: "ops@example.test" })).rejects.toMatchObject({ code: "FORBIDDEN" });
		await expect(api("alice").grant({ userId: "alice", reason })).rejects.toMatchObject({ code: "FORBIDDEN" });
		await expect(api("alice").revoke({ userId: "ops", reason })).rejects.toMatchObject({ code: "FORBIDDEN" });
		await expect(api("ops", "apiKey").grant({ userId: "alice", reason })).rejects.toMatchObject({ code: "FORBIDDEN" });
		expect(await role("alice")).toBe("user");
		expect(await role("ops")).toBe("admin");
	});

	it("finds one account by exact email (any case) or username, masks the email, and never by part of a name", async () => {
		expect(await api("ops").find({ query: "alice@example.test" })).toMatchObject({
			id: "alice",
			emailMasked: "A•••@Example.test",
			isOperator: false,
		});
		expect(await api("ops").find({ query: "alice" })).toMatchObject({ id: "alice" });
		expect(await api("ops").find({ query: "ali" })).toBeNull();
		expect(await api("ops").find({ query: "Fixture" })).toBeNull();
	});

	it("grants the role only to a verified account, records why, and the new operator can act at once", async () => {
		await expect(api("ops").grant({ userId: "bob", reason })).rejects.toMatchObject({ code: "BAD_REQUEST" });
		await expect(api("ops").grant({ userId: "alice", reason: "short" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
		await api("ops").grant({ userId: "alice", reason });
		expect(await role("alice")).toBe("admin");
		await expect(api("ops").grant({ userId: "alice", reason })).rejects.toMatchObject({ code: "CONFLICT" });
		const view = await api("alice").view({});
		expect(view.operators.map((row) => [row.id, row.you])).toEqual([
			["alice", true],
			["ops", false],
		]);
		expect(view.history[0]).toMatchObject({
			action: "grant",
			targetName: "Alice Fixture",
			changedByName: "Ops Person",
			reason,
		});
	});

	it("never removes the last operator, lets one remove themself while another remains, and records it", async () => {
		await expect(api("ops").revoke({ userId: "ops", reason })).rejects.toMatchObject({ code: "CONFLICT" });
		await api("ops").grant({ userId: "alice", reason });
		await api("alice").revoke({ userId: "alice", reason: "Handing operations back to Ops" });
		expect(await role("alice")).toBe("user");
		await expect(api("alice").view({})).rejects.toMatchObject({ code: "FORBIDDEN" });
		await expect(api("ops").revoke({ userId: "alice", reason })).rejects.toMatchObject({ code: "NOT_FOUND" });
		const history = (await api("ops").view({})).history;
		expect(history.map((row) => row.action)).toEqual(["revoke", "grant"]);
		expect(history[0]).toMatchObject({ targetName: "Alice Fixture", changedByName: "Alice Fixture" });
	});

	it("lets two operators remove each other at the same moment without leaving none", async () => {
		await api("ops").grant({ userId: "alice", reason });
		const results = await Promise.allSettled([
			api("ops").revoke({ userId: "alice", reason }),
			api("alice").revoke({ userId: "ops", reason }),
		]);
		expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
		expect((await pool.query("SELECT count(*)::int AS n FROM \"user\" WHERE role = 'admin'")).rows[0].n).toBe(1);
	});

	describe("banned accounts", () => {
		const sessions = async (userId: string) =>
			(await pool.query("SELECT count(*)::int AS n FROM session WHERE user_id = $1", [userId])).rows[0].n;
		const banRow = async (id: string) =>
			(await pool.query('SELECT banned, ban_reason, ban_expires FROM "user" WHERE id = $1', [id])).rows[0];
		const addSession = (userId: string) =>
			getDb()
				.insert(tables.session)
				.values({ token: `t_${randomUUID()}`, userId, expiresAt: new Date(Date.now() + 86_400_000) });

		it("refuses bans and lifts to an ordinary account and to an API key", async () => {
			await expect(api("alice").bans.view({})).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(api("alice").bans.ban({ userId: "bob", reason })).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(api("ops", "apiKey").bans.ban({ userId: "bob", reason })).rejects.toMatchObject({
				code: "FORBIDDEN",
			});
			await expect(api("alice").bans.lift({ userId: "bob", reason })).rejects.toMatchObject({ code: "FORBIDDEN" });
			expect((await banRow("bob")).banned).toBe(false);
		});

		it("bans until lifted, signs the account out everywhere, keeps the reason from the user row, and records it", async () => {
			await addSession("alice");
			await addSession("alice");
			await addSession("ops");
			await api("ops").bans.ban({ userId: "alice", reason: "Posted fake job adverts twice" });
			expect(await sessions("alice")).toBe(0);
			expect(await sessions("ops")).toBe(1);
			expect(await banRow("alice")).toMatchObject({
				banned: true,
				ban_reason: "Banned by an operator",
				ban_expires: null,
			});
			const view = await api("ops").bans.view({});
			expect(view.banned).toEqual([
				expect.objectContaining({
					id: "alice",
					emailMasked: "A•••@Example.test",
					reason: "Posted fake job adverts twice",
					bannedByName: "Ops Person",
					expiresAt: null,
				}),
			]);
			expect(view.history[0]).toMatchObject({
				action: "ban",
				targetName: "Alice Fixture",
				changedByName: "Ops Person",
			});
			expect(await api("ops").find({ query: "alice" })).toMatchObject({ banned: true });
			await expect(api("ops").bans.ban({ userId: "alice", reason })).rejects.toMatchObject({ code: "CONFLICT" });
			await expect(api("ops").grant({ userId: "alice", reason })).rejects.toMatchObject({ code: "BAD_REQUEST" });
		});

		it("never bans an operator or yourself, needs a reason, and caps a timed ban", async () => {
			await api("ops").grant({ userId: "alice", reason });
			await expect(api("ops").bans.ban({ userId: "alice", reason })).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await expect(api("ops").bans.ban({ userId: "ops", reason })).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await expect(api("ops").bans.ban({ userId: "bob", reason: "short" })).rejects.toMatchObject({
				code: "BAD_REQUEST",
			});
			await expect(api("ops").bans.ban({ userId: "bob", reason, days: 366 })).rejects.toMatchObject({
				code: "BAD_REQUEST",
			});
			await expect(api("ops").bans.ban({ userId: "nobody", reason })).rejects.toMatchObject({ code: "NOT_FOUND" });
			expect((await banRow("alice")).banned).toBe(false);
			expect((await banRow("ops")).banned).toBe(false);
		});

		it("ends a timed ban by itself: it stops counting once its end has passed", async () => {
			await api("ops").bans.ban({ userId: "bob", reason, days: 7 });
			const until = (await banRow("bob")).ban_expires as Date;
			expect(Math.round((until.getTime() - Date.now()) / 86_400_000)).toBe(7);
			expect((await api("ops").bans.view({})).banned.map((row) => row.id)).toEqual(["bob"]);
			await pool.query(`UPDATE "user" SET ban_expires = now() - interval '1 minute' WHERE id = 'bob'`);
			expect((await api("ops").bans.view({})).banned).toEqual([]);
			expect(await api("ops").find({ query: "bob" })).toMatchObject({ banned: false });
			// An ended ban can be replaced by a new one.
			await api("ops").bans.ban({ userId: "bob", reason });
			expect((await api("ops").bans.view({})).banned.map((row) => row.id)).toEqual(["bob"]);
		});

		it("lifts a ban with a reason and records it; lifting an account that isn't banned is refused", async () => {
			await expect(api("ops").bans.lift({ userId: "alice", reason })).rejects.toMatchObject({ code: "CONFLICT" });
			await api("ops").bans.ban({ userId: "alice", reason, days: 30 });
			await api("ops").bans.lift({ userId: "alice", reason: "Appeal accepted on review" });
			expect(await banRow("alice")).toMatchObject({ banned: false, ban_reason: null, ban_expires: null });
			const view = await api("ops").bans.view({});
			expect(view.banned).toEqual([]);
			expect(view.history.map((row) => row.action)).toEqual(["lift", "ban"]);
			expect(view.history[1]?.expiresAt).not.toBeNull();
		});

		it("never lets a ban and an operator grant for the same account both succeed at the same moment", async () => {
			await pool.query(`UPDATE "user" SET email_verified = true WHERE id = 'bob'`);
			const results = await Promise.allSettled([
				api("ops").bans.ban({ userId: "bob", reason }),
				api("ops").grant({ userId: "bob", reason }),
			]);
			expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
			const row = (await pool.query('SELECT role, banned FROM "user" WHERE id = $1', ["bob"])).rows[0];
			expect(row.role === "admin" && row.banned).toBe(false);
		});
	});

	describe("audit log", () => {
		const at = (iso: string) => new Date(iso);

		it("is refused to an ordinary account and to an API key", async () => {
			await expect(api("alice").audit({})).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(api("ops", "apiKey").audit({})).rejects.toMatchObject({ code: "FORBIDDEN" });
		});

		it("lists every kind of operator record newest first, with names as they were, and filters by category", async () => {
			const db = getDb();
			await db.insert(tables.jobSourceApproval).values({
				registryId: "jobicy",
				scope: "Remote UK jobs, credited",
				approvedBy: "ops",
				approvedByName: "Ops Person",
				approvedAt: at("2026-12-01T09:00:00Z"),
				revokedAt: at("2026-12-01T10:00:00Z"),
				revokedBy: "ops",
			});
			await db.insert(tables.jobSourceTerms).values({
				registryId: "jobicy",
				status: "unreviewed",
				note: "Terms page changed; reading again",
				editedBy: "ops",
				editedByName: "Ops Person",
				editedAt: at("2026-12-01T11:00:00Z"),
			});
			await db.insert(tables.sponsorRegisterImport).values({
				market: "GB",
				registerName: "Register of licensed sponsors: workers",
				batchId: "b1",
				fileName: "register.csv",
				sourceUrl: "https://example.test/register",
				rowsRead: 10,
				imported: 9,
				rejected: 1,
				skipped: 0,
				duplicates: 0,
				replaced: 0,
				importedBy: "ops",
				importedByName: "Ops Person",
				importedAt: at("2026-12-01T12:00:00Z"),
			});
			await db.insert(tables.operatorAction).values([
				{
					kind: "register.remove",
					subject: "GB",
					detail: "9",
					actorId: "ops",
					actorName: "Ops Person",
					at: at("2026-12-01T13:00:00Z"),
				},
				{
					kind: "board.read",
					subject: "Jobicy UK (jobicy)",
					detail: "unchanged",
					actorId: "ops",
					actorName: "Ops Person",
					at: at("2026-12-01T14:00:00Z"),
				},
			]);
			await api("ops").grant({ userId: "alice", reason });
			await api("ops").bans.ban({ userId: "bob", reason: "Posted fake job adverts twice", days: 7 });
			// Names recorded with a change stay as they were; the revoker, recorded by id only, shows today's name.
			await pool.query(`UPDATE "user" SET name = 'Renamed Ops' WHERE id = 'ops'`);

			const log = await api("alice").audit({});
			expect(log.entries.map((entry) => entry.kind)).toEqual([
				"account.ban",
				"operator.grant",
				"board.read",
				"register.remove",
				"register.import",
				"source.terms",
				"source.revoke",
				"source.approve",
			]);
			expect(log.nextCursor).toBeNull();
			const byKind = Object.fromEntries(log.entries.map((entry) => [entry.kind, entry]));
			expect(byKind["account.ban"]).toMatchObject({
				subject: "Bob Fixture",
				actorName: "Ops Person",
				detail: "Posted fake job adverts twice",
			});
			expect(byKind["account.ban"]?.until).not.toBeNull();
			expect(byKind["board.read"]).toMatchObject({ subject: "Jobicy UK (jobicy)", detail: "unchanged", count: null });
			expect(byKind["register.remove"]).toMatchObject({ subject: "GB", detail: null, count: 9 });
			expect(byKind["register.import"]).toMatchObject({
				subject: "Register of licensed sponsors: workers (GB)",
				detail: "register.csv",
				count: 9,
			});
			expect(byKind["source.approve"]).toMatchObject({
				subject: "Jobicy (remote jobs open to the UK and Europe)",
				actorName: "Ops Person",
				detail: "Remote UK jobs, credited",
			});
			expect(byKind["source.revoke"]).toMatchObject({ actorName: "Renamed Ops", detail: null });

			const kinds = async (category: "roles" | "bans" | "sources" | "boards" | "registers") =>
				(await api("ops").audit({ category })).entries.map((entry) => entry.kind);
			expect(await kinds("roles")).toEqual(["operator.grant"]);
			expect(await kinds("bans")).toEqual(["account.ban"]);
			expect(await kinds("sources")).toEqual(["source.terms", "source.revoke", "source.approve"]);
			expect(await kinds("boards")).toEqual(["board.read"]);
			expect(await kinds("registers")).toEqual(["register.remove", "register.import"]);
		});

		it("pages 50 at a time without skipping or repeating entries, even many recorded in the same microsecond", async () => {
			const same = at("2026-12-02T08:00:00.123456Z");
			await getDb()
				.insert(tables.operatorAction)
				.values(
					Array.from({ length: 70 }, (_, index) => ({
						kind: index % 2 ? "board.add" : "register.remove",
						subject: `Thing ${index}`,
						actorId: "ops",
						actorName: "Ops Person",
						at: same,
					})),
				);
			await pool.query(
				`INSERT INTO operator_role_change (id, action, target_name, changed_by_name, reason, changed_at)
				 SELECT 'r' || g, 'grant', 'Someone ' || g, 'Ops Person', 'Fixture change for paging', '2026-12-02T08:00:00.123456Z'
				 FROM generate_series(1, 40) g`,
			);
			const seen: string[] = [];
			let cursor: string | undefined;
			let pages = 0;
			do {
				const page = await api("ops").audit(cursor ? { cursor } : {});
				expect(page.entries.length).toBeLessThanOrEqual(50);
				seen.push(...page.entries.map((entry) => entry.id));
				cursor = page.nextCursor ?? undefined;
				pages += 1;
			} while (cursor && pages < 10);
			expect(pages).toBe(3);
			expect(seen).toHaveLength(110);
			expect(new Set(seen).size).toBe(110);

			const boards: string[] = [];
			cursor = undefined;
			do {
				const page = await api("ops").audit({ category: "boards", ...(cursor ? { cursor } : {}) });
				boards.push(...page.entries.map((entry) => entry.id));
				cursor = page.nextCursor ?? undefined;
			} while (cursor);
			expect(new Set(boards).size).toBe(35);
		});

		it("refuses a cursor that isn't one it gave out", async () => {
			await expect(api("ops").audit({ cursor: "x'; drop table user; --" })).rejects.toMatchObject({
				code: "BAD_REQUEST",
			});
		});
	});
});
