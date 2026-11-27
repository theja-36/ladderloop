import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { generateText } from "ai";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { truncateCascade } from "../../test-database";

// Privacy mode, spending caps, token metering and local query understanding against real PostgreSQL, with fake local
// and remote model servers. No real model is called.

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
vi.mock("@reactive-resume/email/transport", () => ({ sendEmail: vi.fn(), sendCareerNotification: vi.fn() }));
vi.mock("../storage/service", () => ({ getStorageService: () => ({ delete: async () => {} }), uploadFile: vi.fn() }));
vi.mock("../resume/events", () => ({ publishResumeUpdated: vi.fn().mockResolvedValue(undefined) }));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("AI routing, privacy, caps and local understanding", () => {
	let pool: Pool;
	let admin: Pool;
	const schemaName = `routing_test_${randomUUID().replaceAll("-", "")}`;
	const received: { server: "local" | "remote"; path: string; body: string }[] = [];
	let remoteStatus = 200;
	let localReply = "";
	let localModels = ["tiny:latest"];

	const completion = () =>
		JSON.stringify({
			id: "c",
			object: "chat.completion",
			created: 0,
			model: "m",
			choices: [{ index: 0, message: { role: "assistant", content: "done" }, finish_reason: "stop" }],
			usage: { prompt_tokens: 1_000, completion_tokens: 200, total_tokens: 1_200 },
		});

	const serve = (server: "local" | "remote") =>
		createServer((request, response) => {
			let body = "";
			request.on("data", (chunk) => (body += chunk));
			request.on("end", () => {
				received.push({ server, path: request.url ?? "", body });
				response.setHeader("content-type", "application/json");
				if (request.url === "/api/tags")
					return response.end(JSON.stringify({ models: localModels.map((name) => ({ name })) }));
				if (request.url === "/api/chat")
					return response.end(
						JSON.stringify({
							model: "tiny",
							created_at: new Date(0).toISOString(),
							message: { role: "assistant", content: localReply },
							done: true,
							done_reason: "stop",
							prompt_eval_count: 50,
							eval_count: 20,
						}),
					);
				response.statusCode = server === "remote" ? remoteStatus : 200;
				response.end(response.statusCode === 200 ? completion() : '{"error":{"message":"no"}}');
			});
		});
	const localServer = serve("local");
	const remoteServer = serve("remote");
	let localURL = "";
	let remoteURL = "";

	beforeAll(async () => {
		await new Promise<void>((resolve) => localServer.listen(0, "127.0.0.1", resolve));
		await new Promise<void>((resolve) => remoteServer.listen(0, "127.0.0.1", resolve));
		localURL = `http://127.0.0.1:${(localServer.address() as AddressInfo).port}/api`;
		remoteURL = `http://127.0.0.1:${(remoteServer.address() as AddressInfo).port}/v1`;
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
		localServer.close();
		remoteServer.close();
		await pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
		await admin?.end();
	});

	beforeEach(async () => {
		Object.assign(fixture.env, {
			APP_URL: "http://localhost:3000",
			AUTH_SECRET: "synthetic-test-secret-at-least-32-chars",
			DATABASE_URL: "unused",
			STORAGE_BACKEND: "local",
			LOCAL_STORAGE_PATH: "/tmp/lol-routing-fixture",
			AI_REQUESTS_PER_WEEK: 0,
			FLAG_DISABLE_API_RATE_LIMIT: true,
			FLAG_ALLOW_UNSAFE_AI_BASE_URL: true,
			ENCRYPTION_SECRET: "synthetic-encryption-secret-32-characters",
			AI_PROVIDER: undefined,
			AI_LOCAL_BASE_URL: localURL,
			AI_LOCAL_MODEL: "tiny",
			AI_MODEL_PRICES: { "openai-compatible/priced": { input: 2, output: 10 } },
			AI_MONTHLY_COST_CAP_USD: 0,
		});
		received.length = 0;
		remoteStatus = 200;
		localReply = "";
		localModels = ["tiny:latest"];
		(await import("./routing")).resetLocalAiProbe();
		(await import("../listings/understand")).clearUnderstandCache();
		await truncateCascade(pool, ["released_username", "storage_cleanup_job", "user"]);
		await fixture.db?.insert(tables.user).values(
			["alice", "bob"].map((id) => ({
				id,
				name: id,
				email: `${id}@example.test`,
				username: `${schemaName}-${id}`,
				displayUsername: `${schemaName}-${id}`,
				timezone: "UTC",
			})),
		);
		for (const [id, userId] of [
			["p-alice", "alice"],
			["p-bob", "bob"],
		])
			await fixture.db?.insert(tables.aiProvider).values({
				id,
				userId: userId as string,
				label: "Fixture",
				provider: "openai-compatible",
				model: "priced",
				baseUrl: remoteURL,
				encryptedApiKey: "x",
				apiKeySalt: "x",
				apiKeyHash: "x",
				apiKeyPreview: "x",
				testStatus: "success",
				enabled: true,
			});
	});

	const call = async (
		options: { model?: string; baseURL?: string; userId?: string; action?: "tailor-resume" | "provider-test" } = {},
	) => {
		const { getModel } = await import("./service");
		const { createAiUsage } = await import("./usage");
		const userId = options.userId ?? "alice";
		return generateText({
			model: getModel({
				provider: "openai-compatible",
				model: options.model ?? "priced",
				apiKey: "synthetic-key",
				baseURL: options.baseURL ?? remoteURL,
				usage: createAiUsage(userId, options.action ?? "tailor-resume", { id: `p-${userId}`, label: "Fixture" }),
			}),
			prompt: "Private synthetic prompt marker",
			maxRetries: 0,
		});
	};
	const rows = async () => (await pool.query("select * from ai_request order by created_at")).rows;
	const setPreference = async (userId: string, privacyMode: "standard" | "local-only", cap: number | null) =>
		(await import("./routing")).saveAiPreference(userId, { privacyMode, monthlyCapMicros: cap });

	it("records the provider's token counts and prices them, with no content", async () => {
		await call();
		const [row] = await rows();
		expect(row).toMatchObject({ is_local: false, input_tokens: 1_000, output_tokens: 200 });
		// 1,000 × $2 and 200 × $10 per million tokens, in millionths of a dollar.
		expect(Number(row.cost_micros)).toBe(4_000);
		expect(JSON.stringify(row)).not.toMatch(/Private synthetic|synthetic-key|done/);
	});

	it("sends nothing to a remote model in local-only mode, and records nothing", async () => {
		await setPreference("alice", "local-only", null);
		await expect(call()).rejects.toMatchObject({ data: { reason: "ai-local-only" } });
		await expect(call({ action: "provider-test" })).rejects.toThrow();
		expect(received).toEqual([]);
		expect(await rows()).toEqual([]);
		// Another account is unaffected.
		await call({ userId: "bob" });
		expect(received).toHaveLength(1);
	});

	it("allows the operator's local origin in local-only mode, without a cost", async () => {
		await setPreference("alice", "local-only", 0);
		await call({ baseURL: localURL.replace(/\/api$/, "/v1") });
		expect(received.map((request) => request.server)).toEqual(["local"]);
		expect(await rows()).toMatchObject([{ is_local: true, cost_micros: null }]);
	});

	it("stops before the cap would be passed, using the lower of the operator's and the person's cap", async () => {
		fixture.env.AI_MONTHLY_COST_CAP_USD = 100;
		// The estimate for tailoring includes 3,000 expected output tokens: 30,000 micros plus the input.
		await setPreference("alice", "standard", 1_000);
		await expect(call()).rejects.toMatchObject({ data: { reason: "ai-cost-cap" } });
		expect(received).toEqual([]);
		await setPreference("alice", "standard", 40_000);
		await call();
		expect(received).toHaveLength(1);
		// Spent 4,000 so far; the next estimate no longer fits under a 33,000 cap.
		await setPreference("alice", "standard", 33_000);
		await expect(call()).rejects.toMatchObject({ data: { reason: "ai-cost-cap" } });
		expect(received).toHaveLength(1);
	});

	it("refuses an unpriced model when a cap is set, and allows it when none is", async () => {
		await call({ model: "unpriced" });
		expect(received).toHaveLength(1);
		await setPreference("alice", "standard", 1_000_000);
		await expect(call({ model: "unpriced" })).rejects.toMatchObject({ data: { reason: "ai-unpriced" } });
		expect(received).toHaveLength(1);
		const { monthlySpendMicros } = await import("./routing");
		expect(await monthlySpendMicros("alice")).toEqual({ spentMicros: 0, unpricedRequests: 1 });
	});

	it("does not charge the cap for a request the provider rejected", async () => {
		remoteStatus = 401;
		await expect(call()).rejects.toThrow();
		expect((await rows()).map((row) => Number(row.cost_micros))).toEqual([0]);
	});

	it("keeps one person's settings and spend away from another's", async () => {
		const { aiRoutingProcedures } = await import("./routing-router");
		const as = (userId: string) =>
			createRouterClient(aiRoutingProcedures, {
				context: {
					locale: "en-US",
					reqHeaders: new Headers(),
					authentication: { user: { id: userId }, method: "session", permissions: ["read", "write", "delete"] },
				} as never,
			});
		const saved = await as("alice").set({ privacyMode: "local-only", monthlyCapUsd: 5 });
		expect(saved).toMatchObject({
			privacyMode: "local-only",
			connection: "remote",
			spend: { ownCapMicros: 5_000_000 },
		});
		expect(saved.tasks.find((task) => task.task === "tailoring")).toMatchObject({
			available: false,
			reason: "privacy-local-only",
		});
		expect(saved.tasks.find((task) => task.task === "query-understanding")).toMatchObject({ route: "local" });
		await call({ userId: "bob" });
		expect(await as("bob").get({})).toMatchObject({
			privacyMode: "standard",
			spend: { ownCapMicros: null, monthMicros: 4_000 },
		});
		expect((await as("alice").get({})).spend.monthMicros).toBe(0);
		await expect(
			createRouterClient(aiRoutingProcedures, {
				context: { locale: "en-US", reqHeaders: new Headers(), authentication: null } as never,
			}).get({}),
		).rejects.toMatchObject({ code: "UNAUTHORIZED" });
	});

	it("reads a sentence with the local model, keeps only what the sentence says, and stores counts only", async () => {
		localReply = JSON.stringify({
			kind: "internship",
			cities: ["London", "Paris"],
			countries: ["US"],
			sponsorship: "offers",
			roles: ["data"],
			experienceLevel: "experienced",
		});
		const { understandSearch } = await import("../listings/understand");
		const result = await understandSearch("alice", "data internships in London");
		expect(result).toMatchObject({ engine: "local-model", localState: "ready" });
		// Paris, the US, sponsorship and a level were invented by the model: none survives.
		expect(result.query).toEqual({ kind: "internship", cities: ["London"], roles: ["data"] });
		const stored = await rows();
		expect(stored).toMatchObject([{ action: "query-understanding", is_local: true, input_tokens: 50 }]);
		expect(JSON.stringify(stored)).not.toMatch(/London|internship/i);

		await understandSearch("alice", "data internships in London");
		expect(received.filter((request) => request.path === "/api/chat")).toHaveLength(1);
		await understandSearch("bob", "data internships in London");
		expect(received.filter((request) => request.path === "/api/chat")).toHaveLength(2);
		expect(received.filter((request) => request.server === "remote")).toEqual([]);
	});

	it("falls back to rules when the local model answers badly, is missing or is not configured", async () => {
		const { understandSearch } = await import("../listings/understand");
		const { resetLocalAiProbe } = await import("./routing");
		localReply = "I cannot help with that.";
		expect(await understandSearch("alice", "remote jobs")).toMatchObject({
			engine: "rules",
			localState: "failed",
			query: { arrangements: ["remote"] },
		});
		localModels = ["other"];
		resetLocalAiProbe();
		expect(await understandSearch("alice", "remote jobs")).toMatchObject({ localState: "model-missing" });
		fixture.env.AI_LOCAL_BASE_URL = undefined;
		resetLocalAiProbe();
		expect(await understandSearch("alice", "remote jobs")).toMatchObject({ localState: "not-configured" });
		expect(received.filter((request) => request.server === "remote")).toEqual([]);
	});

	it("reports one person's cost by month, feature and model, and rechecks the local model only after a pause", async () => {
		const row = {
			operationId: "op",
			action: "improve" as const,
			providerId: "p",
			label: "P",
			provider: "openai",
			model: "m",
		};
		await fixture.db?.insert(tables.aiRequest).values([
			{
				...row,
				userId: "alice",
				inputTokens: 100,
				outputTokens: 10,
				costMicros: 500,
				createdAt: new Date("2026-11-03"),
			},
			{ ...row, userId: "alice", createdAt: new Date("2026-11-04") },
			{ ...row, userId: "alice", model: "tiny", isLocal: true, createdAt: new Date("2026-10-04") },
			{ ...row, userId: "alice", createdAt: new Date("2026-01-04") },
			{ ...row, userId: "bob", costMicros: 9_000, createdAt: new Date("2026-11-05") },
		]);
		const { aiCostReport, localAiHealth, resetLocalAiProbe } = await import("./routing");
		const report = await aiCostReport("alice", new Date("2026-11-27"));
		expect(report).toMatchObject([
			{ month: "2026-11", requests: 2, inputTokens: 100, outputTokens: 10, costMicros: 500, unpriced: 1 },
			{ month: "2026-10", model: "tiny", isLocal: true, requests: 1, costMicros: 0, unpriced: 0 },
		]);

		resetLocalAiProbe();
		const asked = () => received.filter((entry) => entry.path === "/api/tags").length;
		const before = asked();
		const first = await localAiHealth(1_000_000);
		expect(first).toMatchObject({ state: "ready", checkedAt: new Date(1_000_000) });
		expect(first.latencyMs).toBeGreaterThanOrEqual(0);
		await localAiHealth(1_002_000, true);
		expect(asked()).toBe(before + 1);
		await localAiHealth(1_010_000);
		expect(asked()).toBe(before + 1);
		await localAiHealth(1_010_000, true);
		expect(asked()).toBe(before + 2);
	});
});
