import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { DEFAULT_ASSISTANT_POLICY } from "@reactive-resume/schema/assistant-access";
import { truncateCascade } from "../../test-database";

// Assistant limits against real PostgreSQL: who may change them, and that one account never sees another's.

const fixture = vi.hoisted(() => ({
	db: undefined as ReturnType<typeof drizzle> | undefined,
}));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("assistant access", () => {
	let pool: Pool;
	let admin: Pool;
	const schemaName = `assistant_test_${randomUUID().replaceAll("-", "")}`;
	const db = () => fixture.db as NonNullable<typeof fixture.db>;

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
		await truncateCascade(pool, ["released_username", "storage_cleanup_job", "job_source", "user"]);
		await db()
			.insert(tables.user)
			.values(
				["alice", "bob"].map((id) => ({
					id,
					name: id,
					email: `${id}@example.test`,
					username: id,
					displayUsername: id,
				})),
			);
	});

	async function client(id: string, method: "session" | "apiKey" | "bearer" = "session") {
		const { assistantAccessRouter } = await import("./router");
		const user = { id, name: id, email: `${id}@example.test`, emailVerified: true };
		return createRouterClient(assistantAccessRouter, {
			context: {
				locale: "en-US",
				reqHeaders: new Headers(),
				authentication: {
					user: { ...user, createdAt: new Date(0), updatedAt: new Date(0) },
					method,
					permissions: ["read", "write", "delete"],
				},
			},
		});
	}

	const open = { ...DEFAULT_ASSISTANT_POLICY, destructive: true, external: true, hideContact: false };

	it("starts with the careful defaults and keeps one person's choices to them", async () => {
		const alice = await client("alice");
		const bob = await client("bob");
		expect((await alice.get()).policy).toEqual(DEFAULT_ASSISTANT_POLICY);
		await alice.save(open);
		expect((await alice.get()).policy).toEqual(open);
		expect((await bob.get()).policy).toEqual(DEFAULT_ASSISTANT_POLICY);
	});

	it.each(["apiKey", "bearer"] as const)(
		"never lets a %s credential change or clear its own limits",
		async (method) => {
			const assistant = await client("alice", method);
			await expect(assistant.save(open)).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(assistant.clearActivity()).rejects.toMatchObject({ code: "FORBIDDEN" });
			expect((await assistant.get()).policy).toEqual(DEFAULT_ASSISTANT_POLICY);
		},
	);

	it("shows and clears only the person's own calls, and drops them after 90 days", async () => {
		const { assistantAccess } = await import("./service");
		const call = { name: "read_resume", category: "read", outcome: "ok", method: "apiKey" } as const;
		await assistantAccess.record("alice", call);
		await assistantAccess.record("bob", { ...call, name: "list_resumes" });
		await db()
			.insert(tables.assistantActivity)
			.values({ ...call, userId: "alice", name: "old_call", createdAt: new Date("2020-01-01") });
		const alice = await client("alice");
		expect((await alice.get()).activity.map((entry) => entry.name)).toEqual(["read_resume"]);
		expect((await pool.query(`select name from assistant_activity where name = 'old_call'`)).rows).toEqual([]);
		await alice.clearActivity();
		expect((await alice.get()).activity).toEqual([]);
		expect((await (await client("bob")).get()).activity.map((entry) => entry.name)).toEqual(["list_resumes"]);
	});

	it("grants nothing beyond reading when a stored policy can't be read", async () => {
		await db()
			.insert(tables.assistantPolicy)
			.values({ userId: "alice", policy: { write: true } as never });
		expect((await (await client("alice")).get()).policy).toMatchObject({
			write: false,
			destructive: false,
			external: false,
		});
	});
});
