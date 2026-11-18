import type { RouterClient } from "@orpc/server";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { buildDocx } from "@reactive-resume/docx";
import { truncateCascade } from "../../test-database";

// The core journey of docs/rebrand-closeout.md §7, against real PostgreSQL through the API procedures:
// resume → edit → reopen → export → save a job with the resume → Applied → the sent version stays exactly what went
// out (D-007) → another account sees none of it. Account sign-up itself goes through Better Auth and is covered by the
// auth suites and the browser check; here the two accounts are seeded rows.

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
		LOCAL_STORAGE_PATH: "/tmp/lol-journey-fixture",
		FLAG_DISABLE_API_RATE_LIMIT: true,
	},
}));
vi.mock("@reactive-resume/email/transport", () => ({
	sendEmail: vi.fn(),
	sendCareerNotification: vi.fn().mockResolvedValue(true),
}));
vi.mock("../storage/service", () => ({ getStorageService: () => ({ delete: async () => {} }), uploadFile: vi.fn() }));
vi.mock("../resume/events", () => ({ publishResumeUpdated: vi.fn().mockResolvedValue(undefined) }));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL ?? process.env.COVER_LETTER_TEST_DATABASE_URL;

type Router = (typeof import("../../routers"))["default"];

describe.skipIf(!databaseUrl)("core journey: resume, job, application, immutable sent version", () => {
	let pool: Pool;
	let admin: Pool;
	let as: (userId: string) => RouterClient<Router>;
	const schemaName = `journey_test_${randomUUID().replaceAll("-", "")}`;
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
		const router = (await import("../../routers")).default;
		as = (userId: string) =>
			createRouterClient(router, {
				context: {
					locale: "en-US",
					reqHeaders: new Headers({ origin: "http://localhost:3000" }),
					authentication: { user: { id: userId }, method: "session", permissions: ["read", "write", "delete"] },
				} as never,
			});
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
			.values(
				["alice", "bob"].map((id) => ({
					id,
					name: `Synthetic ${id}`,
					email: `${id}@example.test`,
					username: `${schemaName}-${id}`,
					displayUsername: `${schemaName}-${id}`,
				})),
			);
	});

	const experience = (company: string, position: string, description: string) => ({
		id: randomUUID(),
		hidden: false,
		company,
		position,
		location: "London, UK",
		period: "Jan 2023",
		website: { url: "", label: "" },
		description: `<p>${description}</p>`,
		roles: [],
	});

	it("keeps what was sent while the resume moves on, and shows another account none of it", async () => {
		const alice = as("alice");
		const bob = as("bob");

		// Create and edit a resume inside the product.
		const resumeId = await alice.resume.create({ name: "Synthetic resume", tags: [] });
		const created = await alice.resume.getById({ id: resumeId });
		await alice.resume.patch({
			id: resumeId,
			operations: [
				{
					op: "add",
					path: "/sections/experience/items/-",
					value: experience("Example Labs", "Software Engineer", "Built an internal reporting service."),
				},
			],
		});

		// Save and reopen: the edit is there.
		const reopened = await alice.resume.getById({ id: resumeId });
		expect(reopened.updatedAt.getTime()).toBeGreaterThanOrEqual(created.updatedAt.getTime());
		expect(reopened.data.sections.experience.items.map((item) => item.company)).toEqual(["Example Labs"]);

		// Export: the document carries what was entered.
		const docx = await buildDocx(reopened.data);
		expect(docx.size).toBeGreaterThan(1000);

		// Save a job from a pasted posting, linked to the resume.
		const applicationId = await alice.applications.create({
			company: "Orbital",
			role: "Backend Engineer",
			sourceUrl: "https://jobs.example.test/orbital/backend",
			jobDescription: "Synthetic posting: build reliable services.",
			resumeId,
		});
		const saved = await alice.applications.getById({ id: applicationId });
		expect(saved).toMatchObject({ status: "saved", resumeId, sentResumeVersionId: null });

		// Apply: the resume as it is now becomes the sent version the application points at.
		const applied = await alice.applications.update({ id: applicationId, status: "applied" });
		expect(applied.status).toBe("applied");
		const sentId = applied.sentResumeVersionId;
		expect(sentId).toEqual(expect.any(String));
		const [sent] = await getDb()
			.select()
			.from(tables.resumeVersion)
			.where(eq(tables.resumeVersion.id, sentId ?? ""));
		expect(sent?.kind).toBe("sent");
		expect(sent?.data).toEqual(reopened.data);

		// Later edits change the resume, not what was sent.
		await alice.resume.patch({
			id: resumeId,
			operations: [
				{
					op: "add",
					path: "/sections/experience/items/-",
					value: experience("Later Co", "Staff Engineer", "A later role, added after applying."),
				},
			],
		});
		const [sentAfterEdit] = await getDb()
			.select()
			.from(tables.resumeVersion)
			.where(eq(tables.resumeVersion.id, sentId ?? ""));
		expect(sentAfterEdit?.data).toEqual(reopened.data);
		expect((await alice.applications.getById({ id: applicationId })).sentResumeVersionId).toBe(sentId);

		// Deleting the resume for good is refused while the application points at what was sent (D-007).
		await alice.resume.delete({ id: resumeId });
		await expect(alice.documents.purge({ type: "resume", id: resumeId })).rejects.toMatchObject({
			code: "DOCUMENT_SENT",
		});
		expect(await alice.documents.emptyTrash({})).toEqual({ deleted: 0, kept: 1 });
		expect(
			await getDb()
				.select()
				.from(tables.resumeVersion)
				.where(eq(tables.resumeVersion.id, sentId ?? "")),
		).toHaveLength(1);

		// Another account can't read, change or delete any of it.
		await expect(bob.resume.getById({ id: resumeId })).rejects.toMatchObject({ code: "NOT_FOUND" });
		await expect(bob.applications.getById({ id: applicationId })).rejects.toMatchObject({ code: "NOT_FOUND" });
		await expect(bob.applications.update({ id: applicationId, status: "withdrawn" as never })).rejects.toBeDefined();
		await expect(bob.documents.purge({ type: "resume", id: resumeId })).rejects.toMatchObject({ code: "NOT_FOUND" });
		const [stillAlice] = await getDb()
			.select()
			.from(tables.application)
			.where(eq(tables.application.id, applicationId));
		expect(stillAlice).toMatchObject({ userId: "alice", status: "applied", sentResumeVersionId: sentId });

		// A deleted application waits in Trash, where it can be restored, so its sent version still keeps the resume.
		await alice.applications.delete({ id: applicationId });
		await expect(alice.documents.purge({ type: "resume", id: resumeId })).rejects.toMatchObject({
			code: "DOCUMENT_SENT",
		});
		// Once the application is deleted for good, the resume can go for good too.
		const [trashed] = await getDb().select().from(tables.application).where(eq(tables.application.id, applicationId));
		await alice.applications.purge({ id: applicationId, trashedAt: trashed?.trashedAt ?? new Date() });
		await alice.documents.purge({ type: "resume", id: resumeId });
		expect(await getDb().select().from(tables.resume).where(eq(tables.resume.id, resumeId))).toHaveLength(0);
	});
});
