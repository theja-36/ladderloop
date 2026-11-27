import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { truncateCascade } from "../../test-database";

// The guide's reads and its set-aside choices against real PostgreSQL. Synthetic personas only.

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

describe.skipIf(!databaseUrl)("guide readiness and next step", () => {
	let pool: Pool;
	let admin: Pool;
	const schemaName = `guide_test_${randomUUID().replaceAll("-", "")}`;
	const now = new Date("2026-11-27T12:00:00Z");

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
		Object.assign(fixture.env, {
			APP_URL: "http://localhost:3000",
			AUTH_SECRET: "synthetic-test-secret-at-least-32-chars",
			ENCRYPTION_SECRET: "synthetic-encryption-secret-32-characters",
			FLAG_DISABLE_API_RATE_LIMIT: true,
		});
		await truncateCascade(pool, ["released_username", "storage_cleanup_job", "user"]);
		await fixture.db?.insert(tables.user).values(
			["alice", "bob"].map((id) => ({
				id,
				name: id,
				email: `${id}@example.test`,
				username: `${schemaName}-${id}`,
				displayUsername: `${schemaName}-${id}`,
				timezone: "Europe/London",
			})),
		);
		await fixture.db?.insert(tables.careerProfile).values({
			userId: "alice",
			data: {
				sponsorshipNeed: "yes",
				onboarding: { status: "completed", step: 10, updatedAt: now.toISOString() },
			} as never,
		});
		await fixture.db?.insert(tables.resume).values([
			{
				id: "alice-resume",
				userId: "alice",
				name: "Synthetic",
				slug: "synthetic",
				data: {
					...structuredClone(defaultResumeData),
					basics: { ...defaultResumeData.basics, name: "Avery Example", headline: "[Your headline]" },
				},
			},
			{ id: "bob-resume", userId: "bob", name: "Bob", slug: "bob", data: structuredClone(defaultResumeData) },
		]);
		await fixture.db?.insert(tables.application).values([
			{
				id: "alice-app",
				userId: "alice",
				company: "Northwind",
				role: "Analyst",
				deadline: "2026-11-30",
				sourceUrl: "https://example.com/role",
				jobDescription: "Reporting work. We are unable to offer visa sponsorship.",
				resumeId: "alice-resume",
			},
			{
				id: "alice-sent",
				userId: "alice",
				company: "Northwind",
				role: "analyst",
				status: "applied",
				submittedAt: now,
			},
			{ id: "bob-app", userId: "bob", company: "Globex", role: "Engineer" },
		]);
	});

	const service = async () => (await import("./service")).guideService;
	const rules = (list: { rule: string }[]) => list.map((entry) => entry.rule);

	it("reads one application's problems from the person's own records", async () => {
		const { findings } = await (await service()).readiness("alice", "alice-app", now);
		expect(rules(findings)).toEqual(
			expect.arrayContaining([
				"sponsorship-denied",
				"resume-contact-missing",
				"resume-placeholder",
				"deadline-soon",
				"already-applied",
				"fit-not-checked",
				"answers-yourself",
			]),
		);
		expect(findings.find((entry) => entry.rule === "sponsorship-denied")?.detail).toBe(
			"We are unable to offer visa sponsorship.",
		);
		expect(rules(findings)).not.toContain("resume-missing");
	});

	it("never reads another person's application or the documents it points to", async () => {
		const guide = await service();
		await expect(guide.readiness("bob", "alice-app", now)).rejects.toMatchObject({ code: "NOT_FOUND" });
		await expect(guide.dismiss("bob", "alice-app", "deadline-soon", now)).rejects.toMatchObject({ code: "NOT_FOUND" });
		// A pointer at someone else's resume reads as no resume.
		await pool.query("update application set resume_id = 'alice-resume' where id = 'bob-app'");
		expect(rules((await guide.readiness("bob", "bob-app", now)).findings)).toContain("resume-missing");
	});

	it("sets a suggestion aside until what it is about changes, and brings it back", async () => {
		const guide = await service();
		await guide.dismiss("alice", "alice-app", "deadline-soon", now);
		let result = await guide.readiness("alice", "alice-app", now);
		expect(rules(result.findings)).not.toContain("deadline-soon");
		expect(rules(result.dismissed)).toEqual(["deadline-soon"]);

		await pool.query("update application set deadline = '2026-12-01' where id = 'alice-app'");
		expect(rules((await guide.readiness("alice", "alice-app", now)).findings)).toContain("deadline-soon");

		await guide.dismiss("alice", "alice-app", "deadline-soon", now);
		await guide.restore("alice", "alice-app", "deadline-soon");
		result = await guide.readiness("alice", "alice-app", now);
		expect(result.dismissed).toEqual([]);
		// Only what is currently true can be set aside, and no wording is stored.
		await expect(guide.dismiss("alice", "alice-app", "resume-missing", now)).rejects.toMatchObject({
			code: "NOT_FOUND",
		});
		await guide.dismiss("alice", "alice-app", "resume-placeholder", now);
		const stored = await pool.query("select * from guide_dismissal");
		expect(JSON.stringify(stored.rows)).not.toContain("Your headline");
	});

	it("suggests one next step, and a closed listing counts", async () => {
		const guide = await service();
		expect((await guide.next("alice", now)).next).toMatchObject({
			application: { id: "alice-app", company: "Northwind", role: "Analyst" },
			level: "fix",
		});
		// Bob has not finished setup and nothing is due, so setting up comes first.
		expect((await guide.next("bob", now)).next).toMatchObject({ rule: "setup-incomplete", application: null });
		await guide.dismiss("bob", "account", "setup-incomplete", now);
		expect((await guide.next("bob", now)).next).toMatchObject({
			application: { id: "bob-app" },
			rule: "resume-missing",
		});

		await fixture.db
			?.insert(tables.jobSource)
			.values({ id: "source", adapter: "sample", label: "Sample board", registryId: "sample", isSample: true });
		await fixture.db?.insert(tables.jobListing).values({
			id: "listing",
			sourceId: "source",
			externalId: "1",
			dedupeKey: "k",
			title: "Analyst",
			company: "Northwind",
			listingUrl: "https://example.com/role",
			contentHash: "h",
			status: "closed",
		});
		await fixture.db
			?.insert(tables.jobListingState)
			.values({ userId: "alice", listingId: "listing", state: "saved", applicationId: "alice-app" });
		const { findings } = await guide.readiness("alice", "alice-app", now);
		expect(findings.find((entry) => entry.rule === "listing-closed")).toMatchObject({
			level: "fix",
			detail: "Sample board",
		});
	});

	it("needs a signed-in person at the API", async () => {
		const { guideRouter } = await import("./router");
		const anonymous = createRouterClient(guideRouter, { context: { reqHeaders: new Headers() } as never });
		await expect(anonymous.next()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
		await expect(anonymous.dismiss({ scope: "account", rule: "no-resume" })).rejects.toMatchObject({
			code: "UNAUTHORIZED",
		});
	});
});
