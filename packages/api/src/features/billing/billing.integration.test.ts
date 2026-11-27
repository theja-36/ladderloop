import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { signTimestampedHmac } from "@reactive-resume/schema/webhook-signature";
import { truncateCascade } from "../../test-database";

// Billing foundation against real PostgreSQL (docs/decisions.md D-027)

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
		LOCAL_STORAGE_PATH: "/tmp/lol-billing-fixture",
		AI_REQUESTS_PER_WEEK: 10,
		AI_REQUESTS_PER_WEEK_EXTENDED: 50,
		BILLING_PROVIDER: "fixture",
		BILLING_WEBHOOK_SECRET: "synthetic-webhook-secret-123",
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

const SECRET = "synthetic-webhook-secret-123";

describe.skipIf(!databaseUrl)("billing foundation", () => {
	let pool: Pool;
	let admin: Pool;
	const schemaName = `billing_test_${randomUUID().replaceAll("-", "")}`;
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
		await truncateCascade(pool, ["released_username", "storage_cleanup_job", "user", "billing_event"]);
		await getDb()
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
	});

	const payload = (over: Record<string, unknown> = {}) => ({
		eventId: randomUUID(),
		type: "subscription.updated",
		occurredAt: "2026-11-18T10:00:00.000Z",
		userId: "alice",
		customerId: "cus_1",
		subscriptionId: "sub_1",
		status: "active",
		planId: "extended",
		currentPeriodEnd: "2026-12-18T10:00:00.000Z",
		cancelAtPeriodEnd: false,
		...over,
	});
	/** Through the adapter, as the webhook route does: signature first, then the core. */
	const deliver = async (body: object, signWith = SECRET) => {
		const { configuredBillingProvider } = await import("./providers");
		const { applyBillingEvent } = await import("./service");
		const raw = JSON.stringify(body);
		const adapter = configuredBillingProvider();
		if (!adapter) throw new Error("The fixture billing provider is not configured in this test.");
		const event = adapter.verifyWebhook(raw, new Headers({ "x-lol-signature": signTimestampedHmac(raw, signWith) }));
		return applyBillingEvent(event);
	};
	const subscriptionOf = async (userId: string) =>
		(await getDb().select().from(tables.subscription).where(eq(tables.subscription.userId, userId)))[0];

	it("applies a verified event once, and a redelivery changes nothing", async () => {
		const body = payload();
		expect(await deliver(body)).toBe("applied");
		expect(await subscriptionOf("alice")).toMatchObject({
			planId: "extended",
			status: "active",
			provider: "fixture",
			providerSubscriptionId: "sub_1",
		});
		expect(await deliver(body)).toBe("duplicate");
		expect(await getDb().select().from(tables.billingEvent)).toHaveLength(1);
	});

	it("rejects an event whose signature is wrong, before anything is recorded", async () => {
		await expect(deliver(payload(), "wrong-secret")).rejects.toMatchObject({ reason: "bad-signature" });
		expect(await getDb().select().from(tables.billingEvent)).toHaveLength(0);
		expect(await subscriptionOf("alice")).toBeUndefined();
	});

	it("records an event for an unknown or missing account and applies it to no one", async () => {
		expect(await deliver(payload({ userId: "nobody" }))).toBe("ignored-unknown-user");
		expect(await deliver(payload({ userId: null }))).toBe("ignored-unknown-user");
		expect(await getDb().select().from(tables.subscription)).toHaveLength(0);
	});

	it("follows the lifecycle, ignores stale and out-of-order events, and keeps a canceled subscription canceled", async () => {
		expect(await deliver(payload({ status: "trialing", type: "checkout.completed" }))).toBe("applied");
		expect(await deliver(payload({ type: "payment.failed", occurredAt: "2026-11-19T00:00:00Z", status: null }))).toBe(
			"applied",
		);
		expect((await subscriptionOf("alice"))?.status).toBe("past_due");
		// Older than the last applied event: ignored, whatever it says.
		expect(await deliver(payload({ occurredAt: "2026-11-18T09:00:00Z", status: "active" }))).toBe("ignored-stale");
		expect((await subscriptionOf("alice"))?.status).toBe("past_due");
		expect(
			await deliver(payload({ type: "payment.succeeded", occurredAt: "2026-11-20T00:00:00Z", status: null })),
		).toBe("applied");
		expect(
			await deliver(payload({ type: "subscription.canceled", occurredAt: "2026-11-21T00:00:00Z", status: null })),
		).toBe("applied");
		expect(await deliver(payload({ occurredAt: "2026-11-22T00:00:00Z" }))).toBe("ignored-invalid");
		expect((await subscriptionOf("alice"))?.status).toBe("canceled");
	});

	it("never lets one account's event touch another account's subscription", async () => {
		await deliver(payload());
		await deliver(payload({ userId: "bob", subscriptionId: "sub_b", status: "trialing" }));
		await deliver(
			payload({
				userId: "bob",
				subscriptionId: "sub_b",
				type: "subscription.canceled",
				occurredAt: "2026-11-19T00:00:00Z",
				status: null,
			}),
		);
		expect((await subscriptionOf("alice"))?.status).toBe("active");
		expect((await subscriptionOf("bob"))?.status).toBe("canceled");
	});

	it("applies concurrent redeliveries of one event exactly once", async () => {
		const body = payload();
		const results = await Promise.all(Array.from({ length: 8 }, () => deliver(body)));
		expect(results.filter((r) => r === "applied")).toHaveLength(1);
		expect(results.filter((r) => r === "duplicate")).toHaveLength(7);
	});

	it("changes the allowance the server enforces, from the plan only, never from the client", async () => {
		const { entitlementsForUser } = await import("./service");
		expect(await entitlementsForUser(getDb() as never, "alice")).toMatchObject({
			planId: "standard",
			aiRequestsPerWeek: 10,
			source: "default",
		});
		await deliver(payload());
		expect(await entitlementsForUser(getDb() as never, "alice")).toMatchObject({
			planId: "extended",
			aiRequestsPerWeek: 50,
			source: "subscription",
		});
		expect(await entitlementsForUser(getDb() as never, "bob")).toMatchObject({
			planId: "standard",
			aiRequestsPerWeek: 10,
		});
		await deliver(payload({ type: "subscription.canceled", occurredAt: "2026-11-19T00:00:00Z", status: null }));
		expect(await entitlementsForUser(getDb() as never, "alice")).toMatchObject({
			planId: "standard",
			source: "default",
		});
	});

	it("enforces the plan's number when a model request is reserved", async () => {
		const { reserveAiRequest } = await import("../ai/usage");
		await getDb().insert(tables.aiProvider).values({
			id: "prov",
			userId: "alice",
			label: "T",
			provider: "openai",
			model: "m",
			encryptedApiKey: "x",
			apiKeySalt: "x",
			apiKeyHash: "x",
			apiKeyPreview: "x",
			testStatus: "success",
			enabled: true,
		});
		const reserve = () =>
			reserveAiRequest(
				{ userId: "alice", operationId: randomUUID(), action: "assistant", providerId: "prov", label: "T" },
				"openai",
				"m",
			).then(
				() => "ok",
				(e: { code?: string }) => e.code ?? "error",
			);
		const standard = await Promise.all(Array.from({ length: 12 }, reserve));
		expect(standard.filter((r) => r === "ok")).toHaveLength(10);
	});

	it("shows an account only its own status, and reports billing as unavailable for checkout", async () => {
		const router = (await import("./router")).billingRouter;
		const as = (userId: string) =>
			createRouterClient(router, {
				context: {
					locale: "en-US",
					reqHeaders: new Headers(),
					authentication: { user: { id: userId }, method: "session", permissions: ["read", "write", "delete"] },
				} as never,
			});
		await deliver(payload());
		const alice = await as("alice").status({});
		const bob = await as("bob").status({});
		expect(alice).toMatchObject({
			configured: true,
			checkoutAvailable: false,
			plan: { id: "extended" },
			subscription: { status: "active" },
		});
		expect(bob).toMatchObject({ plan: { id: "standard" }, subscription: null });
		// Fixture adapter has no checkout: refused, never faked.
		await expect(as("alice").startCheckout({ planId: "extended" })).rejects.toMatchObject({
			code: "BILLING_NOT_CONFIGURED",
		});
	});

	it("removes the subscription with the account but keeps the event record", async () => {
		await deliver(payload());
		await getDb().delete(tables.user).where(eq(tables.user.id, "alice"));
		expect(await subscriptionOf("alice")).toBeUndefined();
		expect(await getDb().select().from(tables.billingEvent)).toHaveLength(1);
	});
});
