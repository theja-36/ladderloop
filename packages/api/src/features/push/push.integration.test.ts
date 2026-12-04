import { randomBytes, createECDH, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { truncateCascade } from "../../test-database";
import { generateVapidKeys } from "./web-push";

// Push devices against real PostgreSQL with stand-in push services: owner scoped, a device belongs to whoever signed in
// on it last, gone devices are removed, and nothing personal is in what is sent.

const fixture = vi.hoisted(() => ({ db: undefined as ReturnType<typeof drizzle> | undefined }));
const vapid = vi.hoisted(() => ({ keys: { publicKey: "", privateKey: "" } }));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));
vi.mock("@reactive-resume/env/server", () => ({
	env: {
		APP_URL: "http://localhost:3000",
		AUTH_SECRET: "isolated-push-secret-at-least-32-characters-long",
		DATABASE_URL: "unused",
		STORAGE_BACKEND: "local",
		FLAG_DISABLE_API_RATE_LIMIT: true,
		get VAPID_PUBLIC_KEY() {
			return vapid.keys.publicKey;
		},
		get VAPID_PRIVATE_KEY() {
			return vapid.keys.privateKey;
		},
		VAPID_SUBJECT: "mailto:ops@example.test",
	},
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL ?? process.env.COVER_LETTER_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("Push devices and sending", () => {
	let pool: Pool;
	let admin: Pool;
	let router: typeof import("./router").pushRouter;
	let service: typeof import("./service");
	const namespace = `push_${randomUUID().replaceAll("-", "")}`;
	const api = (userId: string) =>
		createRouterClient(router, {
			context: {
				locale: "en-US",
				reqHeaders: new Headers(),
				authentication: { user: { id: userId }, method: "bearer", permissions: ["read", "write", "delete"] },
			} as never,
		});
	const browser = () => {
		const keys = createECDH("prime256v1");
		keys.generateKeys();
		return { p256dh: keys.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") };
	};

	beforeAll(async () => {
		vapid.keys = generateVapidKeys();
		admin = new Pool({ connectionString: databaseUrl });
		await admin.query(`CREATE SCHEMA ${namespace}`);
		pool = new Pool({ connectionString: databaseUrl, max: 4, options: `-c search_path=${namespace}` });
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
		router = (await import("./router")).pushRouter;
		service = await import("./service");
	}, 60_000);
	afterAll(async () => {
		await pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${namespace} CASCADE`);
		await admin?.end();
	});
	beforeEach(async () => {
		await truncateCascade(pool, ["user"]);
		await fixture.db?.insert(tables.user).values(
			["alice", "bob"].map((id) => ({
				id,
				name: id,
				email: `${id}@example.test`,
				emailVerified: true,
				username: id,
				displayUsername: id,
			})),
		);
	});

	it("keeps each person's devices to themselves, and moves a device to whoever signs in on it", async () => {
		const phone = await api("alice").register({
			kind: "expo",
			token: "ExponentPushToken[abcdefghijklmnop]",
			label: "Phone",
		});
		expect(await api("alice").devices()).toHaveLength(1);
		expect(await api("bob").devices()).toEqual([]);
		// Bob cannot remove Alice's device.
		await api("bob").remove({ id: phone.id });
		expect(await api("alice").devices()).toHaveLength(1);
		// Bob signs in on the same phone: it is his now, and Alice no longer gets notices there.
		await api("bob").register({ kind: "expo", token: "ExponentPushToken[abcdefghijklmnop]", label: "Phone" });
		expect(await api("alice").devices()).toEqual([]);
		expect(await api("bob").devices()).toHaveLength(1);
	});

	it("refuses endpoints that are not a browser push service", async () => {
		await expect(
			api("alice").register({ kind: "web", endpoint: "https://169.254.169.254/latest", ...browser(), label: "" }),
		).rejects.toMatchObject({ code: "BAD_REQUEST" });
		await expect(api("alice").register({ kind: "expo", token: "not-a-token", label: "" })).rejects.toMatchObject({
			code: "BAD_REQUEST",
		});
	});

	it("sends fixed words with a link only, and removes devices the service says are gone", async () => {
		await api("alice").register({ kind: "expo", token: "ExponentPushToken[aaaaaaaaaaaaaaaa]", label: "Old phone" });
		await api("alice").register({ kind: "expo", token: "ExponentPushToken[bbbbbbbbbbbbbbbb]", label: "Phone" });
		await api("alice").register({
			kind: "web",
			endpoint: "https://fcm.googleapis.com/fcm/send/xyz",
			...browser(),
			label: "",
		});
		const bodies: string[] = [];
		const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			if (url.startsWith("https://exp.host")) {
				const body = String(init?.body);
				bodies.push(body);
				const gone = body.includes("aaaaaaaa");
				return Response.json({
					data: [gone ? { status: "error", details: { error: "DeviceNotRegistered" } } : { status: "ok" }],
				});
			}
			return new Response(null, { status: 201 });
		}) as typeof fetch;
		const accepted = await service.sendPush("alice", { kind: "reply", url: "/dashboard/applications" }, { fetcher });
		expect(accepted).toBe(2);
		expect(bodies.join("")).toContain("An employer replied");
		expect(bodies.join("")).not.toMatch(/Northwind|@example/);
		expect((await api("alice").devices()).map((device) => device.label).sort()).toEqual(["", "Phone"]);
		expect(await service.sendPush("bob", { kind: "matches", count: 2, url: "/dashboard/discover" }, { fetcher })).toBe(
			0,
		);
	});
});
