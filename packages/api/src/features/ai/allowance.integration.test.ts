import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { truncateCascade } from "../../test-database";

// The server-side AI allowance predicate against real PostgreSQL (docs/decisions.md D-024): counted per account, per
// calendar week in the account's own time zone, provider tests exempt, 0 means unlimited.

const fixture = vi.hoisted(() => ({ db: undefined as ReturnType<typeof drizzle> | undefined }));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));
vi.mock("@reactive-resume/env/server", () => ({
	env: {
		APP_URL: "http://localhost:3000",
		AUTH_SECRET: "synthetic-test-secret-at-least-32-chars",
		DATABASE_URL: "unused",
		STORAGE_BACKEND: "local",
		LOCAL_STORAGE_PATH: "/tmp/lol-allowance-fixture",
		AI_REQUESTS_PER_WEEK: 0,
		FLAG_DISABLE_API_RATE_LIMIT: true,
		// On, to show that the switch alone fetches nothing: the registry has no permitted source.
		FLAG_ENABLE_JOB_SOURCE_FETCH: true,
	},
}));
vi.mock("@reactive-resume/email/transport", () => ({
	sendEmail: vi.fn(),
	sendCareerNotification: vi.fn().mockResolvedValue(true),
}));
vi.mock("../storage/service", () => ({ getStorageService: () => ({ delete: async () => {} }), uploadFile: vi.fn() }));
vi.mock("../resume/events", () => ({ publishResumeUpdated: vi.fn().mockResolvedValue(undefined) }));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL ?? process.env.COVER_LETTER_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("AI allowance", () => {
	let pool: Pool;
	let admin: Pool;
	const schemaName = `allowance_test_${randomUUID().replaceAll("-", "")}`;
	const getDb = () => {
		if (!fixture.db) throw new Error("Fixture database unavailable");
		return fixture.db;
	};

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

	beforeEach(async () => {
		await truncateCascade(pool, ["released_username", "storage_cleanup_job", "user"]);
		await getDb()
			.insert(tables.user)
			.values([
				{
					id: "alice",
					name: "Alice",
					email: "alice@example.test",
					username: `${schemaName}-a`,
					displayUsername: `${schemaName}-a`,
					timezone: "UTC",
				},
				{
					id: "sydney",
					name: "Syd",
					email: "syd@example.test",
					username: `${schemaName}-s`,
					displayUsername: `${schemaName}-s`,
					timezone: "Australia/Sydney",
				},
			]);
	});

	const record = (userId: string, createdAt: string, action = "assistant") =>
		getDb()
			.insert(tables.aiRequest)
			.values({
				userId,
				operationId: randomUUID(),
				action: action as never,
				providerId: "p",
				label: "Test",
				provider: "openai",
				model: "m",
				createdAt: new Date(createdAt),
			});

	const NOW = new Date("2026-11-18T10:00:00Z"); // a Wednesday; this week began Monday 2026-11-16

	it("lets requests through under the allowance and refuses at it, with a reason a client can act on", async () => {
		const { assertWithinAiAllowance } = await import("./usage");
		await record("alice", "2026-11-16T09:00:00Z");
		await record("alice", "2026-11-17T09:00:00Z");
		await expect(assertWithinAiAllowance(getDb() as never, "alice", "assistant", 3, NOW)).resolves.toBeUndefined();
		await record("alice", "2026-11-18T09:00:00Z");
		await expect(assertWithinAiAllowance(getDb() as never, "alice", "assistant", 3, NOW)).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
			data: { reason: "ai-allowance", allowance: 3 },
		});
	});

	it("counts only this week, only this account, and neither provider tests nor local search reading", async () => {
		const { assertWithinAiAllowance } = await import("./usage");
		await record("alice", "2026-11-15T23:00:00Z"); // last week
		await record("alice", "2026-11-17T09:00:00Z", "provider-test");
		await record("alice", "2026-11-17T09:00:00Z", "query-understanding");
		await record("sydney", "2026-11-17T09:00:00Z");
		await record("sydney", "2026-11-17T10:00:00Z");
		await expect(assertWithinAiAllowance(getDb() as never, "alice", "assistant", 1, NOW)).resolves.toBeUndefined();
		// A provider test is never refused, whatever the count.
		await expect(assertWithinAiAllowance(getDb() as never, "sydney", "provider-test", 1, NOW)).resolves.toBeUndefined();
	});

	it("counts the calendar week in UTC, so changing the account's time zone cannot open a new window", async () => {
		const { assertWithinAiAllowance } = await import("./usage");
		// Sunday 22:00 UTC is Monday morning in Sydney. Under a per-time-zone week that would reset the count for Sydney.
		await record("sydney", "2026-11-15T22:00:00Z");
		const mondayInSydney = new Date("2026-11-16T01:00:00Z");
		// Still last week in UTC (Monday starts at 00:00 UTC): the request belongs to the old week and does not count.
		await expect(
			assertWithinAiAllowance(getDb() as never, "sydney", "assistant", 1, mondayInSydney),
		).resolves.toBeUndefined();
		// Changing the stored time zone changes nothing about enforcement.
		await getDb().update(tables.user).set({ timezone: "Pacific/Kiritimati" }).where(eq(tables.user.id, "alice"));
		await record("alice", "2026-11-17T09:00:00Z");
		await expect(assertWithinAiAllowance(getDb() as never, "alice", "assistant", 1, NOW)).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		});
		await getDb().update(tables.user).set({ timezone: "Pacific/Pago_Pago" }).where(eq(tables.user.id, "alice"));
		await expect(assertWithinAiAllowance(getDb() as never, "alice", "assistant", 1, NOW)).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		});
	});

	it("resets exactly at Monday 00:00 UTC", async () => {
		const { assertWithinAiAllowance } = await import("./usage");
		await record("alice", "2026-11-15T23:59:59Z");
		await expect(
			assertWithinAiAllowance(getDb() as never, "alice", "assistant", 1, new Date("2026-11-15T23:59:59.500Z")),
		).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
		await expect(
			assertWithinAiAllowance(getDb() as never, "alice", "assistant", 1, new Date("2026-11-16T00:00:00Z")),
		).resolves.toBeUndefined();
		await record("alice", "2026-11-16T00:00:00Z");
		await expect(
			assertWithinAiAllowance(getDb() as never, "alice", "assistant", 1, new Date("2026-11-16T00:00:01Z")),
		).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
	});

	it("is exact under concurrency: parallel reservations never exceed the allowance, and each is recorded once", async () => {
		const { reserveAiRequest } = await import("./usage");
		await getDb().insert(tables.aiProvider).values({
			id: "prov-a",
			userId: "alice",
			label: "Test",
			provider: "openai",
			model: "m",
			encryptedApiKey: "x",
			apiKeySalt: "x",
			apiKeyHash: "x",
			apiKeyPreview: "x",
			testStatus: "success",
			enabled: true,
		});
		const attempt = () =>
			reserveAiRequest(
				{ userId: "alice", operationId: randomUUID(), action: "assistant", providerId: "prov-a", label: "Test" },
				"openai",
				"m",
				{ allowance: 5 },
			).then(
				() => "ok" as const,
				(error: { code?: string }) => error.code ?? "error",
			);
		const results = await Promise.all(Array.from({ length: 20 }, attempt));
		expect(results.filter((result) => result === "ok")).toHaveLength(5);
		expect(results.filter((result) => result === "TOO_MANY_REQUESTS")).toHaveLength(15);
		const rows = await getDb().select().from(tables.aiRequest).where(eq(tables.aiRequest.userId, "alice"));
		expect(rows).toHaveLength(5);
	});

	it("counts a reserved request even if the call it was for later fails", async () => {
		const { reserveAiRequest, assertWithinAiAllowance } = await import("./usage");
		await getDb().insert(tables.aiProvider).values({
			id: "prov-b",
			userId: "alice",
			label: "Test",
			provider: "openai",
			model: "m",
			encryptedApiKey: "x",
			apiKeySalt: "x",
			apiKeyHash: "x",
			apiKeyPreview: "x",
			testStatus: "success",
			enabled: true,
		});
		await reserveAiRequest(
			{ userId: "alice", operationId: randomUUID(), action: "assistant", providerId: "prov-b", label: "T" },
			"openai",
			"m",
			{ allowance: 1 },
		);
		// The provider call that follows may fail; the reservation stays, because a request was made.
		await expect(assertWithinAiAllowance(getDb() as never, "alice", "assistant", 1)).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
		});
	});

	it("only ever counts the caller's own requests, and a request for another account's provider is refused", async () => {
		const { reserveAiRequest } = await import("./usage");
		await getDb().insert(tables.aiProvider).values({
			id: "prov-c",
			userId: "sydney",
			label: "Syd",
			provider: "openai",
			model: "m",
			encryptedApiKey: "x",
			apiKeySalt: "x",
			apiKeyHash: "x",
			apiKeyPreview: "x",
			testStatus: "success",
			enabled: true,
		});
		await expect(
			reserveAiRequest(
				{ userId: "alice", operationId: randomUUID(), action: "assistant", providerId: "prov-c", label: "x" },
				"openai",
				"m",
				{ allowance: 5 },
			),
		).rejects.toMatchObject({ code: "NOT_FOUND" });
	});

	it("treats 0 as no limit", async () => {
		const { assertWithinAiAllowance } = await import("./usage");
		for (let i = 0; i < 5; i++) await record("alice", "2026-11-17T09:00:00Z");
		await expect(assertWithinAiAllowance(getDb() as never, "alice", "assistant", 0, NOW)).resolves.toBeUndefined();
	});
});
