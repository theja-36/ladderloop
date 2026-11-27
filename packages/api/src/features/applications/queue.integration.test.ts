import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { truncateCascade } from "../../test-database";

// The application queue against real PostgreSQL. The packet itself (real documents, fingerprint) is covered with the
// packet's own tests; here it is stood in for, so the queue's rules are what is measured. Synthetic only.

const fixture = vi.hoisted(() => ({
	db: undefined as ReturnType<typeof drizzle> | undefined,
	env: {} as Record<string, unknown>,
}));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));
vi.mock("@reactive-resume/env/server", () => ({ env: fixture.env }));
const packets = vi.hoisted(() => ({ review: vi.fn(), export: vi.fn() }));
vi.mock("./packet", () => ({ applicationPackets: packets }));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL;
const fingerprint = "a".repeat(64);
const now = new Date("2026-11-27T12:00:00Z");

describe.skipIf(!databaseUrl)("application queue", () => {
	let pool: Pool;
	let admin: Pool;
	const schemaName = `queue_test_${randomUUID().replaceAll("-", "")}`;
	const db = () => fixture.db as NonNullable<typeof fixture.db>;
	const queue = async () => (await import("./queue")).applyQueue;

	beforeAll(async () => {
		admin = new Pool({ connectionString: databaseUrl });
		await admin.query(`CREATE SCHEMA ${schemaName}`);
		pool = new Pool({ connectionString: databaseUrl, max: 4, options: `-c search_path=${schemaName}` });
		fixture.db = drizzle({ client: pool });
		const migrations = new URL("../../../../../migrations/", import.meta.url);
		const directories = (await readdir(migrations, { withFileTypes: true }))
			.filter((entry) => entry.isDirectory() && /^\d+_/.test(entry.name))
			.map((entry) => entry.name)
			.sort();
		for (const directory of directories) {
			const migration = await readFile(new URL(`${directory}/migration.sql`, migrations), "utf8");
			await pool.query(migration.replaceAll('"public".', ""));
		}
	}, 60_000);

	afterAll(async () => {
		await pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
		await admin?.end();
	});

	const app = (id: string, userId: string, extra: Partial<typeof tables.application.$inferInsert> = {}) => ({
		id,
		userId,
		company: `Company ${id}`,
		role: "Engineer",
		resumeId: `${userId}-resume`,
		sourceUrl: `https://jobs.lever.co/fictional/${id}`,
		...extra,
	});

	beforeEach(async () => {
		packets.review.mockReset().mockResolvedValue({ fingerprint });
		packets.export.mockReset().mockResolvedValue({ format: "reactive-resume-application-packet" });
		await truncateCascade(pool, ["released_username", "storage_cleanup_job", "job_source", "user"]);
		await db()
			.insert(tables.user)
			.values(
				["alice", "bob"].map((id) => ({
					id,
					name: id,
					email: `${id}@example.test`,
					username: `${schemaName}-${id}`,
					displayUsername: `${schemaName}-${id}`,
				})),
			);
		await db()
			.insert(tables.resume)
			.values(
				["alice", "bob"].map((id) => ({
					id: `${id}-resume`,
					userId: id,
					name: "Resume",
					slug: `${id}-resume`,
					data: {} as never,
				})),
			);
		await db()
			.insert(tables.application)
			.values([
				app("one", "alice"),
				app("bare", "alice", { resumeId: null, sourceUrl: null }),
				app("sent", "alice", { status: "applied" }),
				// The same posting as "sent", written with a tracking parameter.
				app("again", "alice", { sourceUrl: "https://jobs.lever.co/fictional/sent/apply?utm_source=x" }),
				app("twin", "alice", { sourceUrl: "https://jobs.lever.co/fictional/one/apply" }),
				app("late", "alice", { deadline: "2026-11-01" }),
				app("other", "bob"),
			]);
	});

	const selection = (applicationId: string) => ({
		applicationId,
		targetUrl: `https://jobs.lever.co/fictional/${applicationId}`,
		includeContact: false,
		answerIds: [],
		letterWords: null,
	});
	const items = async (userId = "alice") => (await (await queue()).overview(userId, now)).items;
	const itemFor = async (applicationId: string) => {
		const item = (await items()).find((entry) => entry.applicationId === applicationId);
		if (!item) throw new Error("Missing item");
		return item;
	};
	const approve = async (applicationId: string) => {
		await (await queue()).add("alice", [applicationId], now);
		const { id } = await itemFor(applicationId);
		await (await queue()).approve("alice", { itemId: id, selection: selection(applicationId), fingerprint }, now);
		return id;
	};
	const code = (value: Promise<unknown>) =>
		value.then(
			() => "ok",
			(error) => (error instanceof ORPCError ? error.code : String(error)),
		);

	it("adds only the person's own saved applications, once each, and never a posting already applied to", async () => {
		const result = await (
			await queue()
		).add("alice", ["one", "other", "sent", "again", "twin", "bare", "late", "missing"], now);
		expect(result.added).toBe(3);
		expect(Object.fromEntries(result.refused.map((entry) => [entry.applicationId, entry.reason]))).toEqual({
			other: "not-found",
			missing: "not-found",
			sent: "not-saved",
			again: "applied-at-address",
			twin: "queued",
		});
		expect((await (await queue()).add("alice", ["one"], now)).refused).toEqual([
			{ applicationId: "one", reason: "queued" },
		]);
		expect((await itemFor("bare")).blockers).toEqual(["no-resume", "no-address"]);
		expect((await itemFor("late")).blockers).toEqual(["deadline-passed"]);
		expect(await itemFor("one")).toMatchObject({ state: "needs-review", destination: "lever", blockers: [] });
	});

	it("shows and changes nothing across accounts", async () => {
		const id = await approve("one");
		const service = await queue();
		const theirs = await service.overview("bob", now);
		expect(theirs).toMatchObject({ items: [], events: [], takenToday: 0 });
		expect(await code(service.approve("bob", { itemId: id, selection: selection("one"), fingerprint }))).toBe(
			"NOT_FOUND",
		);
		expect(await code(service.take("bob", id))).toBe("NOT_FOUND");
		expect(await code(service.remove("bob", id))).toBe("NOT_FOUND");
		await service.setPaused("bob", true);
		expect((await service.overview("alice", now)).paused).toBe(false);
		expect(packets.export).not.toHaveBeenCalled();
	});

	it("approves only the exact review shown, and only when nothing blocks it", async () => {
		const service = await queue();
		await service.add("alice", ["one", "bare"], now);
		const one = await itemFor("one");
		const bare = await itemFor("bare");
		expect(
			await code(
				service.approve("alice", { itemId: one.id, selection: selection("one"), fingerprint: "b".repeat(64) }, now),
			),
		).toBe("CONFLICT");
		expect(
			await code(service.approve("alice", { itemId: one.id, selection: selection("bare"), fingerprint }, now)),
		).toBe("BAD_REQUEST");
		expect(
			await code(service.approve("alice", { itemId: bare.id, selection: selection("bare"), fingerprint }, now)),
		).toBe("CONFLICT");
		expect(await code(service.take("alice", one.id, undefined, now))).toBe("CONFLICT");
		expect((await itemFor("one")).state).toBe("needs-review");
	});

	it("hands out an approved packet only while unpaused, and drops the approval when the records have changed", async () => {
		const id = await approve("one");
		const service = await queue();
		await service.setPaused("alice", true);
		expect(await code(service.take("alice", id, undefined, now))).toBe("CONFLICT");
		expect(packets.export).not.toHaveBeenCalled();
		await service.setPaused("alice", false);

		packets.export.mockRejectedValueOnce(new ORPCError("CONFLICT"));
		expect(await code(service.take("alice", id, undefined, now))).toBe("CONFLICT");
		expect(await itemFor("one")).toMatchObject({ state: "needs-review", selection: null });
		expect((await service.overview("alice", now)).takenToday).toBe(0);

		await service.approve("alice", { itemId: id, selection: selection("one"), fingerprint }, now);
		await service.take("alice", id, undefined, now);
		expect(packets.export).toHaveBeenLastCalledWith(
			"alice",
			{ selection: selection("one"), fingerprint, reviewed: true },
			undefined,
		);
		// The stored copy comes back with its keys reordered; the fingerprint needs the original order.
		expect(Object.keys(packets.export.mock.lastCall?.[1].selection)).toEqual(Object.keys(selection("one")));
		expect((await itemFor("one")).state).toBe("taken");
		const overview = await service.overview("alice", now);
		expect(overview.takenToday).toBe(1);
		expect(overview.events.map((event) => event.action)).toEqual(
			expect.arrayContaining(["added", "approved", "paused", "resumed", "taken"]),
		);
		expect(overview.events.filter((event) => event.action === "taken")).toHaveLength(1);
	});

	it("limits how many applications are taken in a day, not how often one is reopened", async () => {
		const extra = Array.from({ length: 11 }, (_, index) => `bulk${index}`);
		await db()
			.insert(tables.application)
			.values(extra.map((id) => app(id, "alice")));
		const ids = [];
		for (const id of extra) ids.push(await approve(id));
		const service = await queue();
		for (const id of ids.slice(0, 10)) await service.take("alice", id, undefined, now);
		expect(await code(service.take("alice", ids[10] as string, undefined, now))).toBe("TOO_MANY_REQUESTS");
		expect(await code(service.take("alice", ids[0] as string, undefined, now))).toBe("ok");
		const tomorrow = new Date(now.getTime() + 86_400_000 + 1000);
		expect(await code(service.take("alice", ids[10] as string, undefined, tomorrow))).toBe("ok");
	});

	it("shows a recorded application as done and removes rows with the account", async () => {
		const id = await approve("one");
		const service = await queue();
		await db().update(tables.application).set({ status: "applied" }).where(eq(tables.application.id, "one"));
		expect(await itemFor("one")).toMatchObject({ state: "recorded", blockers: [] });
		expect(await code(service.take("alice", id, undefined, now))).toBe("CONFLICT");
		await service.remove("alice", id);
		expect(await items()).toEqual([]);
		await db().delete(tables.user).where(eq(tables.user.id, "alice"));
		expect(await db().select().from(tables.applyQueueItem)).toEqual([]);
		expect(await db().select().from(tables.applyQueueEvent)).toEqual([]);
		expect(await db().select().from(tables.applyQueueState)).toEqual([]);
	});
});
