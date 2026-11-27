import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { sampleResumeData } from "@reactive-resume/schema/resume/sample";
import { truncateCascade } from "../../test-database";
import { resumeLines } from "./snapshot";

// Teams and reviews against real PostgreSQL: what an outsider, a member, a reviewer and a manager can each see and do.
// Synthetic people only.

const fixture = vi.hoisted(() => ({ db: undefined as ReturnType<typeof drizzle> | undefined }));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));

describe("the copy a reviewer reads", () => {
	it("holds the document's words and none of its contact fields", () => {
		const text = JSON.stringify(resumeLines(sampleResumeData));
		expect(text).toContain(sampleResumeData.basics.name);
		expect(text).toContain(sampleResumeData.sections.experience.items[0]?.company ?? "missing");
		for (const value of [
			sampleResumeData.basics.email,
			sampleResumeData.basics.phone,
			sampleResumeData.basics.location,
		])
			expect(text).not.toContain(value);
		expect(new Set(resumeLines(sampleResumeData).map((line) => line.key)).size).toBe(
			resumeLines(sampleResumeData).length,
		);
	});
});

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL;
const now = new Date("2026-11-27T12:00:00Z");
const people = ["owner", "admin", "coach", "sam", "outsider"] as const;
type Person = (typeof people)[number];

describe.skipIf(!databaseUrl)("teams", () => {
	let pool: Pool;
	let admin: Pool;
	const schemaName = `teams_test_${randomUUID().replaceAll("-", "")}`;
	const db = () => fixture.db as NonNullable<typeof fixture.db>;
	const teams = async () => (await import("./service")).teamService;
	const reviews = async () => (await import("./reviews")).reviewService;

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
				people.map((id) => ({
					id,
					name: id,
					email: `${id}@example.test`,
					username: id,
					displayUsername: id,
				})),
			);
		await db()
			.insert(tables.resume)
			.values({ id: "sam-resume", userId: "sam", name: "Sam's resume", slug: "sam", data: sampleResumeData });
		await db()
			.insert(tables.application)
			.values({ id: "sam-app", userId: "sam", company: "Northwind", role: "Analyst", notes: "private note" });
	});

	async function join(teamId: string, by: Person, who: Person, role: "admin" | "reviewer" | "member") {
		const service = await teams();
		const { token } = await service.invite(by, { teamId, email: `${who}@example.test`, role }, now);
		await service.accept(who, `${who}@example.test`, token, now);
	}

	async function team(requireApproval = false) {
		const service = await teams();
		const { teamId } = await service.create("owner", "Careers club");
		await join(teamId, "owner", "admin", "admin");
		await join(teamId, "owner", "coach", "reviewer");
		await join(teamId, "owner", "sam", "member");
		if (requireApproval)
			await service.saveSettings("owner", { teamId, name: "Careers club", sharingEnabled: true, requireApproval });
		return teamId;
	}

	const ask = async (teamId: string, reviewerId: string | null = "coach") =>
		(
			await (
				await reviews()
			).request(
				"sam",
				{ teamId, document: { kind: "resume", id: "sam-resume" }, question: "Too long?", days: 3, reviewerId },
				now,
			)
		).reviewId;

	const refused = (code: string) => ({ code });

	it("tells an outsider the team and its reviews don't exist", async () => {
		const teamId = await team();
		const reviewId = await ask(teamId);
		const service = await teams();
		const review = await reviews();
		for (const attempt of [
			() => service.detail("outsider", teamId),
			() => service.invite("outsider", { teamId, email: "x@example.test", role: "member" }),
			() => service.addResource("outsider", { teamId, title: "t", url: "", note: "" }),
			() => service.removeMember("outsider", teamId, "sam"),
			() => service.remove("outsider", teamId),
			() => review.detail("outsider", reviewId),
			() => review.withdraw("outsider", reviewId),
			() => ask(teamId).then(() => review.detail("outsider", reviewId)),
		])
			await expect(attempt()).rejects.toMatchObject(refused("NOT_FOUND"));
		await expect(
			review.request(
				"outsider",
				{ teamId, document: { kind: "resume", id: "sam-resume" }, question: "", days: 3, reviewerId: null },
				now,
			),
		).rejects.toMatchObject(refused("NOT_FOUND"));
		expect(await service.list("outsider")).toEqual([]);
	});

	it("opens an invitation only for the invited email, once, and not after it expires or is cancelled", async () => {
		const service = await teams();
		const { teamId } = await service.create("owner", "Club");
		const invite = (email = "sam@example.test") => service.invite("owner", { teamId, email, role: "member" }, now);
		const first = await invite();
		await expect(service.accept("outsider", "outsider@example.test", first.token, now)).rejects.toMatchObject(
			refused("NOT_FOUND"),
		);
		const later = new Date(now.getTime() + 8 * 86_400_000);
		await expect(service.accept("sam", "sam@example.test", first.token, later)).rejects.toMatchObject(
			refused("NOT_FOUND"),
		);
		const second = await invite();
		// Replaced by the second.
		await expect(service.accept("sam", "sam@example.test", first.token, now)).rejects.toBeTruthy();
		await service.accept("sam", "SAM@example.test", second.token, now);
		await expect(service.accept("sam", "sam@example.test", second.token, now)).rejects.toBeTruthy();
		const third = await invite("coach@example.test");
		const [open] = (await service.detail("owner", teamId, now)).invites;
		await service.revokeInvite("owner", teamId, open?.id ?? "");
		await expect(service.accept("coach", "coach@example.test", third.token, now)).rejects.toBeTruthy();
		// The token itself is never stored.
		const stored = await pool.query("select token_hash from team_invite");
		expect(JSON.stringify(stored.rows)).not.toContain(second.token);
	});

	it("keeps member powers with managers and admin powers with the owner", async () => {
		const teamId = await team();
		const service = await teams();
		const forbidden = [
			() => service.invite("sam", { teamId, email: "x@example.test", role: "member" }),
			() => service.invite("coach", { teamId, email: "x@example.test", role: "member" }),
			() => service.invite("admin", { teamId, email: "x@example.test", role: "admin" }),
			() => service.changeRole("admin", { teamId, userId: "sam", role: "reviewer" }),
			() => service.removeMember("sam", teamId, "coach"),
			() => service.remove("admin", teamId),
		];
		for (const attempt of forbidden) await expect(attempt()).rejects.toMatchObject(refused("FORBIDDEN"));
		await expect(service.removeMember("admin", teamId, "owner")).rejects.toMatchObject(refused("CONFLICT"));
		await expect(service.removeMember("owner", teamId, "owner")).rejects.toMatchObject(refused("CONFLICT"));
		const member = await service.detail("sam", teamId, now);
		expect(member.invites).toEqual([]);
		expect(member.events.every((event) => event.actor === "sam")).toBe(true);
		await service.changeRole("owner", { teamId, userId: "admin", role: "owner" });
		expect((await service.detail("admin", teamId, now)).role).toBe("owner");
		expect((await service.detail("owner", teamId, now)).role).toBe("admin");
	});

	it("shows on the board only what a member put there, and only employer, role and stage", async () => {
		const teamId = await team();
		const service = await teams();
		expect((await service.detail("owner", teamId, now)).board).toEqual([]);
		await expect(service.share("owner", { teamId, applicationId: "sam-app", shared: true })).rejects.toMatchObject(
			refused("NOT_FOUND"),
		);
		await service.share("sam", { teamId, applicationId: "sam-app", shared: true });
		const seen = await service.detail("coach", teamId, now);
		expect(seen.board).toEqual([
			{ applicationId: "sam-app", member: "sam", you: false, company: "Northwind", role: "Analyst", status: "saved" },
		]);
		expect(JSON.stringify(seen)).not.toContain("private note");
		await service.saveSettings("owner", { teamId, name: "Club", sharingEnabled: false, requireApproval: false });
		await service.saveSettings("owner", { teamId, name: "Club", sharingEnabled: true, requireApproval: false });
		expect((await service.detail("owner", teamId, now)).board).toEqual([]);
	});

	it("takes a review from request to close, hiding the document and notes from those who don't need them", async () => {
		const teamId = await team();
		const review = await reviews();
		const reviewId = await ask(teamId, null);
		const unassigned = await review.detail("admin", reviewId, now);
		expect(unassigned).toMatchObject({ lines: null, title: "", question: "", state: "requested" });
		await expect(review.detail("coach", reviewId, now)).rejects.toMatchObject(refused("NOT_FOUND"));
		await expect(review.assign("sam", reviewId, "coach")).rejects.toMatchObject(refused("CONFLICT"));
		await expect(review.assign("admin", reviewId, "sam")).rejects.toMatchObject(refused("CONFLICT"));
		await review.assign("admin", reviewId, "coach");

		const forCoach = await review.detail("coach", reviewId, now);
		expect(forCoach.lines?.length).toBeGreaterThan(3);
		expect((await review.detail("admin", reviewId, now)).lines).toBeNull();
		await expect(review.submit("coach", reviewId, now)).rejects.toMatchObject(refused("CONFLICT"));
		await review.comment("coach", { reviewId, lineKey: forCoach.lines?.[1]?.key ?? null, body: "Shorter." });
		await expect(review.comment("coach", { reviewId, lineKey: "nope", body: "x" })).rejects.toMatchObject(
			refused("BAD_REQUEST"),
		);
		// Not delivered yet.
		expect((await review.detail("sam", reviewId, now)).comments).toEqual([]);
		await review.submit("coach", reviewId, now);
		expect((await review.detail("sam", reviewId, now)).comments.map((entry) => entry.body)).toEqual(["Shorter."]);
		expect((await review.detail("admin", reviewId, now)).comments).toEqual([]);
		await review.close("sam", reviewId, now);
		expect((await review.detail("coach", reviewId, now)).lines).toBeNull();
	});

	it("holds a review for a second manager when approval is on", async () => {
		const teamId = await team(true);
		const review = await reviews();
		const reviewId = await ask(teamId);
		await review.comment("coach", { reviewId, lineKey: null, body: "Good." });
		await review.submit("coach", reviewId, now);
		expect(await review.detail("sam", reviewId, now)).toMatchObject({ state: "submitted", comments: [] });
		expect((await review.detail("admin", reviewId, now)).can.decide).toBe(true);
		await expect(review.decide("sam", reviewId, true)).rejects.toMatchObject(refused("CONFLICT"));
		await review.decide("admin", reviewId, false, now);
		expect((await review.detail("admin", reviewId, now)).lines).toBeNull();
		await review.submit("coach", reviewId, now);
		await review.decide("owner", reviewId, true, now);
		expect((await review.detail("sam", reviewId, now)).comments).toHaveLength(1);
	});

	it("erases the copy and notes on withdrawal, and when the person who asked leaves", async () => {
		const teamId = await team();
		const review = await reviews();
		const first = await ask(teamId);
		await review.comment("coach", { reviewId: first, lineKey: null, body: "Note." });
		await review.withdraw("sam", first, now);
		const second = await ask(teamId);
		await (await teams()).removeMember("sam", teamId, "sam");
		for (const id of [first, second]) {
			const [row] = await db().select().from(tables.teamReview).where(eq(tables.teamReview.id, id));
			expect(row).toMatchObject({ state: "withdrawn", lines: [], title: "", question: "" });
			await expect(review.detail("sam", id, now)).rejects.toMatchObject(refused("NOT_FOUND"));
			expect((await review.detail("coach", id, now)).lines).toBeNull();
		}
		expect(await db().select().from(tables.teamReviewComment)).toEqual([]);
	});

	it("takes a document away from a reviewer who is removed", async () => {
		const teamId = await team();
		const review = await reviews();
		const reviewId = await ask(teamId);
		await (await teams()).removeMember("admin", teamId, "coach");
		await expect(review.detail("coach", reviewId, now)).rejects.toMatchObject(refused("NOT_FOUND"));
		expect(await review.detail("sam", reviewId, now)).toMatchObject({ state: "requested", reviewer: null });
	});

	it("keeps membership changes in the browser", async () => {
		const { teamsRouter } = await import("./router");
		const client = createRouterClient(teamsRouter, {
			context: {
				locale: "en-US",
				reqHeaders: new Headers(),
				authentication: {
					user: {
						id: "owner",
						name: "owner",
						email: "owner@example.test",
						emailVerified: true,
						createdAt: new Date(0),
						updatedAt: new Date(0),
					},
					method: "apiKey",
					permissions: ["read", "write", "delete"],
				},
			},
		});
		await expect(client.create({ name: "x" })).rejects.toMatchObject(refused("FORBIDDEN"));
		await expect(client.invite({ teamId: "t", email: "a@example.test", role: "member" })).rejects.toMatchObject(
			refused("FORBIDDEN"),
		);
		expect(await client.list()).toEqual([]);
	});
});
