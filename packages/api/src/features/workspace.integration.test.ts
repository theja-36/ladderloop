import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";
import { truncateCascade } from "../test-database";

// Product-v3 records against real PostgreSQL: ownership, the rules that protect people, and removal. Synthetic only.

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
const email = vi.hoisted(() => ({ sendEmail: vi.fn(), sendCareerNotification: vi.fn() }));
vi.mock("@reactive-resume/email/transport", () => email);
vi.mock("./storage/service", () => ({ getStorageService: () => ({ delete: async () => {} }), uploadFile: vi.fn() }));
vi.mock("./resume/events", () => ({ publishResumeUpdated: vi.fn().mockResolvedValue(undefined) }));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("product-v3 records", () => {
	let pool: Pool;
	let admin: Pool;
	const schemaName = `workspace_test_${randomUUID().replaceAll("-", "")}`;
	const now = new Date("2026-11-27T12:00:00Z");
	const days = (count: number) => new Date(now.getTime() + count * 86_400_000);

	beforeAll(async () => {
		admin = new Pool({ connectionString: databaseUrl });
		await admin.query(`CREATE SCHEMA ${schemaName}`);
		pool = new Pool({ connectionString: databaseUrl, max: 4, options: `-c search_path=${schemaName}` });
		fixture.db = drizzle({ client: pool });
		const migrations = new URL("../../../../migrations/", import.meta.url);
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
		for (const key of Object.keys(fixture.env)) delete fixture.env[key];
		Object.assign(fixture.env, {
			APP_URL: "http://localhost:3000",
			AUTH_SECRET: "synthetic-test-secret-at-least-32-chars",
			ENCRYPTION_SECRET: "synthetic-encryption-secret-32-characters",
			FLAG_DISABLE_API_RATE_LIMIT: true,
			FLAG_ENABLE_SAMPLE_LISTINGS: false,
			FLAG_ENABLE_GITHUB_READ: false,
			FLAG_ENABLE_GMAIL: false,
			AI_CREDITS_PER_MONTH: 0,
		});
		await truncateCascade(pool, ["released_username", "storage_cleanup_job", "job_source", "user"]);
		const db = fixture.db as NonNullable<typeof fixture.db>;
		await db.insert(tables.user).values(
			["alice", "bob"].map((id) => ({
				id,
				name: id === "alice" ? "Avery Example" : "Blake Example",
				email: `${id}@example.test`,
				username: `${schemaName}-${id}`,
				displayUsername: `${schemaName}-${id}`,
				timezone: "Europe/London",
			})),
		);
		await db.insert(tables.application).values([
			{ id: "alice-app", userId: "alice", company: "Northwind", role: "Graduate Analyst", deadline: "2026-12-04" },
			{ id: "bob-app", userId: "bob", company: "Globex", role: "Engineer" },
		]);
		const fact = (id: string, userId: string, text: string, category: "experience" | "skill" | "preference") => ({
			id,
			userId,
			text,
			category,
			source: { kind: "manual" as const, id: "", quote: "" },
			sourceKey: id,
		});
		await db
			.insert(tables.careerFact)
			.values([
				fact("alice-fact", "alice", "Built a reporting dashboard", "experience"),
				fact("alice-skill", "alice", "PostgreSQL", "skill"),
				fact("alice-pref", "alice", "Prefers remote work", "preference"),
				fact("bob-fact", "bob", "Ran a build server", "experience"),
			]);
		await db
			.insert(tables.jobSource)
			.values({ id: "source", adapter: "fixture", label: "Test board", registryId: "fixture" });
		const listing = (id: string, company: string, title: string, extra: Record<string, unknown> = {}) => ({
			id,
			sourceId: "source",
			externalId: id,
			dedupeKey: id,
			title,
			company,
			listingUrl: `https://example.test/${id}`,
			contentHash: id,
			...extra,
		});
		await db
			.insert(tables.jobListing)
			.values([
				listing("l1", "Northwind Ltd", "Graduate Analyst", { deadline: "2026-12-10" }),
				listing("l2", "Northwind", "Senior Analyst"),
				listing("l3", "Hidden Sample Co", "Intern", { isSample: true }),
			]);
	});

	describe("email updates", () => {
		const message =
			"From: Hiring <people@northwind.test>\nSubject: Next step\n\nWe would like to invite you to an interview next week. Secret reference 4411.";
		const service = async () => (await import("./status-signals/service")).statusSignalService;

		it("stores only the sentence, domain and subject, and moves nothing until confirmed", async () => {
			const updates = await service();
			const { signal } = await updates.read("alice", message, now);
			expect(signal).toMatchObject({
				suggestedStatus: "interview",
				senderDomain: "northwind.test",
				subject: "Next step",
				application: { id: "alice-app", status: "saved" },
				state: "pending",
			});
			const stored = JSON.stringify((await pool.query("select * from status_signal")).rows);
			expect(stored).not.toContain("4411");
			expect(stored).not.toContain("people@");
			// Reading the same message again adds nothing.
			await updates.read("alice", message, now);
			expect((await updates.list("alice", now)).length).toBe(1);

			// The person corrects the suggestion; their choice is what happens.
			await updates.confirm("alice", { id: signal?.id as string, applicationId: "alice-app", status: "screening" });
			const [application] = (await pool.query("select status from application where id = 'alice-app'")).rows;
			expect(application).toEqual({ status: "screening" });
			expect((await updates.list("alice", now))[0]).toMatchObject({ state: "applied", appliedStatus: "screening" });
		});

		it("reads no mailbox while Gmail is switched off, and only suggests when a fixture stands in", async () => {
			const updates = await service();
			const raw = btoa(message.replaceAll("\n", "\r\n"));
			const fetcher = vi.fn(async (url: string | URL | Request) =>
				Response.json(String(url).includes("?maxResults") ? { messages: [{ id: "m1" }] } : { raw }),
			) as unknown as typeof fetch;
			await expect(updates.readMailbox("alice", "synthetic", fetcher, now)).rejects.toMatchObject({
				code: "FORBIDDEN",
			});
			expect(fetcher).not.toHaveBeenCalled();
			fixture.env["FLAG_ENABLE_GMAIL"] = true;
			await expect(updates.readMailbox("alice", "synthetic", fetcher, now)).resolves.toEqual({ suggested: 1 });
			expect((await pool.query("select status from application where id = 'alice-app'")).rows[0]).toEqual({
				status: "saved",
			});
		});

		it("stores nothing for a message that says nothing", async () => {
			await expect((await service()).read("alice", "Lunch on Friday?", now)).resolves.toEqual({ signal: null });
			expect((await pool.query("select count(*)::int as n from status_signal")).rows[0]).toEqual({ n: 0 });
		});

		it("keeps one person's suggestions and applications from another", async () => {
			const updates = await service();
			const id = (await updates.read("alice", message, now)).signal?.id as string;
			expect(await updates.list("bob", now)).toEqual([]);
			for (const attempt of [
				() => updates.confirm("bob", { id, applicationId: "bob-app", status: "interview" }),
				() => updates.dismiss("bob", id),
				() => updates.delete("bob", id),
				() => updates.confirm("alice", { id, applicationId: "bob-app", status: "interview" }),
			])
				await expect(attempt()).rejects.toMatchObject({ code: "NOT_FOUND" });
			const [other] = (await pool.query("select status from application where id = 'bob-app'")).rows;
			expect(other).toEqual({ status: "saved" });
		});

		it("deletes suggestions after their keeping time", async () => {
			const updates = await service();
			const { purgeStatusSignals } = await import("./status-signals/service");
			const id = (await updates.read("alice", message, now)).signal?.id as string;
			await purgeStatusSignals(days(29));
			expect((await pool.query("select count(*)::int as n from status_signal")).rows[0]).toEqual({ n: 1 });
			await updates.dismiss("alice", id);
			await purgeStatusSignals(days(31));
			expect((await pool.query("select count(*)::int as n from status_signal")).rows[0]).toEqual({ n: 1 });
			await purgeStatusSignals(days(400));
			expect((await pool.query("select count(*)::int as n from status_signal")).rows[0]).toEqual({ n: 0 });
		});
	});

	describe("outreach", () => {
		const service = async () => (await import("./outreach/service")).outreachService;
		const contact = {
			name: "Riley",
			role: "Recruiter",
			company: "Northwind",
			email: "Riley@northwind.test",
			emailSource: "Their business card",
			confirmed: true as const,
		};
		const ready = async () => {
			const outreach = await service();
			const { id } = await outreach.addContact("alice", contact, now);
			const draft = await outreach.createDraft("alice", {
				contactId: id,
				applicationId: "alice-app",
				factIds: ["alice-fact"],
			});
			return { outreach, contactId: id, draft };
		};
		const finish = (draftId: string) => ({
			id: draftId,
			subject: "A question",
			body: "Hello Riley. May I ask one thing?",
		});

		it("can't approve a draft with unfilled parts, and an edit ends an approval", async () => {
			const { outreach, draft } = await ready();
			expect(draft.body).toContain("Built a reporting dashboard");
			expect(draft.blockers).toContain("placeholder");
			await expect(
				outreach.approve("alice", { id: draft.id, payloadHash: draft.payloadHash }, now),
			).rejects.toMatchObject({ code: "BAD_REQUEST" });
			const edited = await outreach.updateDraft("alice", finish(draft.id));
			// Approving the text that was on screen before the edit is refused.
			await expect(
				outreach.approve("alice", { id: draft.id, payloadHash: draft.payloadHash }, now),
			).rejects.toMatchObject({ code: "CONFLICT" });
			const approved = await outreach.approve("alice", { id: draft.id, payloadHash: edited.payloadHash }, now);
			expect(approved.approvedAt).not.toBeNull();
			const changed = await outreach.updateDraft("alice", { ...finish(draft.id), body: "Hello Riley. Two things?" });
			expect(changed.approvedAt).toBeNull();
			await expect(outreach.recordSent("alice", draft.id, now)).rejects.toMatchObject({ code: "BAD_REQUEST" });
		});

		it("stops at an opt-out or a reply, and remembers an opt-out after the contact is deleted", async () => {
			const { outreach, contactId, draft } = await ready();
			const edited = await outreach.updateDraft("alice", finish(draft.id));
			await outreach.approve("alice", { id: draft.id, payloadHash: edited.payloadHash }, now);
			await outreach.setReplied("alice", contactId, true, now);
			let overview = await outreach.overview("alice", now);
			expect(overview.contacts[0]?.drafts[0]).toMatchObject({ approvedAt: null, blockers: ["replied"] });
			await outreach.setReplied("alice", contactId, false, now);
			await outreach.setSuppressed("alice", contactId, true);
			await expect(
				outreach.approve("alice", { id: draft.id, payloadHash: edited.payloadHash }, now),
			).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await outreach.deleteContact("alice", contactId);
			await outreach.addContact("alice", { ...contact, email: "riley@northwind.test" }, now);
			overview = await outreach.overview("alice", now);
			expect(overview.contacts[0]?.suppressed).toBe(true);
		});

		it("limits approvals per day, even after drafts are deleted", async () => {
			const { outreach, contactId } = await ready();
			for (let index = 0; index < 10; index++) {
				const draft = await outreach.createDraft("alice", { contactId, applicationId: null, factIds: [] });
				const edited = await outreach.updateDraft("alice", finish(draft.id));
				await outreach.approve("alice", { id: draft.id, payloadHash: edited.payloadHash }, now);
				await outreach.deleteDraft("alice", draft.id);
			}
			const draft = await outreach.createDraft("alice", { contactId, applicationId: null, factIds: [] });
			const edited = await outreach.updateDraft("alice", finish(draft.id));
			await expect(
				outreach.approve("alice", { id: draft.id, payloadHash: edited.payloadHash }, now),
			).rejects.toMatchObject({ code: "BAD_REQUEST" });
			expect((await outreach.overview("alice", now)).approvalsLeftToday).toBe(0);
			expect((await outreach.overview("alice", days(2))).approvalsLeftToday).toBe(10);
		});

		it("keeps a contact without an address, and drafts nothing until one is confirmed", async () => {
			const outreach = await service();
			const person = {
				name: "Sam",
				company: "Northwind",
				relationship: "alumni" as const,
				referral: "to-ask" as const,
			};
			await expect(outreach.addContact("alice", { ...person, email: "sam@northwind.test" }, now)).rejects.toMatchObject(
				{ code: "BAD_REQUEST" },
			);
			const { id } = await outreach.addContact("alice", { ...person, nextFollowUpOn: "2026-01-02" }, now);
			expect((await outreach.overview("alice", now)).contacts[0]).toMatchObject({
				email: null,
				confirmedAt: null,
				referral: "to-ask",
				relationship: "alumni",
			});
			await expect(
				outreach.createDraft("alice", { contactId: id, applicationId: null, factIds: [] }),
			).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await expect(outreach.setSuppressed("alice", id, true)).rejects.toMatchObject({ code: "BAD_REQUEST" });

			// An overdue follow-up stays listed, and only for its owner.
			const readiness = (await import("./readiness/service")).readinessService;
			expect((await readiness.overview("alice", now)).deadlines).toContainEqual(
				expect.objectContaining({ kind: "follow-up", id, title: "Sam", date: "2026-01-02" }),
			);
			expect((await readiness.overview("bob", now)).deadlines).toEqual([]);
		});

		it("asks again for a changed address, ends approvals, and keeps an opt-out with the person", async () => {
			const { outreach, contactId, draft } = await ready();
			const edited = await outreach.updateDraft("alice", finish(draft.id));
			await outreach.approve("alice", { id: draft.id, payloadHash: edited.payloadHash }, now);
			const moved = { ...contact, id: contactId, email: "riley.new@northwind.test" };
			await expect(outreach.updateContact("alice", { ...moved, confirmed: false }, now)).rejects.toMatchObject({
				code: "BAD_REQUEST",
			});
			// Editing other details keeps the confirmed address and the approval.
			await outreach.updateContact(
				"alice",
				{ ...contact, id: contactId, confirmed: false, note: "Met at a fair" },
				now,
			);
			expect((await outreach.overview("alice", now)).contacts[0]?.drafts[0]?.approvedAt).not.toBeNull();

			await outreach.setSuppressed("alice", contactId, true);
			await expect(
				outreach.updateContact("alice", { ...moved, email: "", emailSource: "", confirmed: false }, now),
			).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await outreach.updateContact("alice", moved, now);
			const [after] = (await outreach.overview("alice", now)).contacts;
			expect(after).toMatchObject({ email: "riley.new@northwind.test", suppressed: true });
			expect(after?.drafts[0]?.approvedAt).toBeNull();
			await expect(outreach.updateContact("bob", moved, now)).rejects.toMatchObject({ code: "NOT_FOUND" });
		});

		it("offers people already named on your applications, without their phone numbers", async () => {
			await pool.query(`update application set contacts = $1 where id = 'alice-app'`, [
				JSON.stringify([
					{ id: "c1", name: "Jo Example", role: "Lead", type: "recruiter", email: "", phone: "5550100" },
				]),
			]);
			const outreach = await service();
			const { candidates } = await outreach.overview("alice", now);
			expect(candidates).toEqual([
				{ name: "Jo Example", role: "Lead", company: "Northwind", email: "", applicationId: "alice-app" },
			]);
			expect((await outreach.overview("bob", now)).candidates).toEqual([]);
			await outreach.addContact("alice", { name: "Jo Example", company: "Northwind" }, now);
			expect((await outreach.overview("alice", now)).candidates).toEqual([]);
		});

		it("never sends, and keeps each person's contacts to themselves", async () => {
			const { outreach, contactId, draft } = await ready();
			expect(await outreach.overview("bob", now)).toMatchObject({ contacts: [], sendingAvailable: false });
			for (const attempt of [
				() => outreach.updateDraft("bob", finish(draft.id)),
				() => outreach.approve("bob", { id: draft.id, payloadHash: draft.payloadHash }, now),
				() => outreach.recordSent("bob", draft.id, now),
				() => outreach.deleteDraft("bob", draft.id),
				() => outreach.deleteContact("bob", contactId),
				() => outreach.setSuppressed("bob", contactId, true),
				() => outreach.setReplied("bob", contactId, true),
				() => outreach.createDraft("bob", { contactId, applicationId: null, factIds: [] }),
				() => outreach.createDraft("alice", { contactId, applicationId: "bob-app", factIds: [] }),
				() => outreach.createDraft("alice", { contactId, applicationId: null, factIds: ["bob-fact"] }),
			])
				await expect(attempt()).rejects.toMatchObject({ code: "NOT_FOUND" });
			const edited = await outreach.updateDraft("alice", finish(draft.id));
			await outreach.approve("alice", { id: draft.id, payloadHash: edited.payloadHash }, now);
			await outreach.recordSent("alice", draft.id, now);
			expect(email.sendEmail).not.toHaveBeenCalled();
			expect(email.sendCareerNotification).not.toHaveBeenCalled();
			for (const file of ["service.ts", "router.ts"]) {
				const source = await readFile(new URL(`./outreach/${file}`, import.meta.url), "utf8");
				expect(source).not.toMatch(/reactive-resume\/email|nodemailer|\bfetch\(/);
			}
		});
	});

	describe("requirement check without a model", () => {
		it("saves a word match for the owner only, and its missing skills become gaps", async () => {
			await pool.query(`update application set job_description = $1 where id = 'alice-app'`, [
				"What you'll need\n- SQL queries against PostgreSQL\n- Kubernetes deployments",
			]);
			const { localFitCheck } = await import("./career/local-check");
			const item = await localFitCheck("alice", "alice-app");
			expect(item?.data).toMatchObject({
				kind: "fit",
				method: "rules",
				requirements: [{ factIds: ["alice-skill"] }, { status: "missing", evidence: "" }],
			});
			expect(email.sendEmail).not.toHaveBeenCalled();
			const readiness = (await import("./readiness/service")).readinessService;
			expect((await readiness.overview("alice", now)).gaps.map((gap) => gap.skill)).toContain("kubernetes");
			expect((await readiness.overview("bob", now)).gaps).toEqual([]);
			await expect(localFitCheck("bob", "alice-app")).rejects.toMatchObject({ code: "NOT_FOUND" });
		});
	});

	describe("employers", () => {
		const service = async () => (await import("./employers/service")).employerService;
		const all = { query: "", followingOnly: false, earlyCareerOnly: false, startupOnly: false };

		it("counts only listings it holds, grouping spellings of one name, and hides samples unless switched on", async () => {
			const employers = await service();
			const result = await employers.list("alice", all);
			expect(result.totalKnown).toBe(1);
			expect(result.employers).toMatchObject([{ key: "northwind", openRoles: 2, earlyCareerRoles: 1 }]);
			fixture.env["FLAG_ENABLE_SAMPLE_LISTINGS"] = true;
			expect((await employers.list("alice", all)).employers).toHaveLength(2);
		});

		it("keeps notes, tags and follows private", async () => {
			const employers = await service();
			await employers.saveNote("alice", { key: "northwind", note: "Met them at a fair", isStartup: true });
			await employers.setFollowing("alice", "northwind", true);
			expect(await employers.detail("alice", "northwind")).toMatchObject({
				note: "Met them at a fair",
				isStartup: true,
				following: true,
				applications: [{ id: "alice-app" }],
			});
			expect(await employers.detail("bob", "northwind")).toMatchObject({
				note: "",
				isStartup: false,
				following: false,
				applications: [],
			});
			expect((await employers.list("bob", { ...all, startupOnly: true })).employers).toEqual([]);
			// An employer known only from someone else's application doesn't exist for you.
			await expect(employers.detail("alice", "globex")).rejects.toMatchObject({ code: "NOT_FOUND" });
		});
	});

	describe("portfolio and project evidence", () => {
		const portfolio = async () => (await import("./portfolio/service")).portfolioService;
		const evidence = async () => (await import("./evidence/service")).evidenceService;
		const repository = {
			url: "https://github.com/avery/ledger",
			description: "A synthetic ledger",
			languages: ["TypeScript"],
			topics: [],
			readme: "Stores entries in PostgreSQL.",
		};

		it("lays out only the person's own records and invents nothing", async () => {
			const saved = await (await evidence()).save("alice", repository, now);
			expect(saved.skills.map((entry) => entry.skill)).toEqual(["TypeScript", "PostgreSQL"]);
			const service = await portfolio();
			const built = await service.generate("alice", {
				title: "Avery Example",
				factIds: ["alice-fact"],
				repositoryIds: [saved.id],
			});
			expect(built.portfolio).toMatchObject({ headline: "", about: "" });
			expect(built.portfolio?.sections.map((section) => [section.title, section.items[0]?.text])).toEqual([
				["Projects", "A synthetic ledger"],
				["Experience", "Built a reporting dashboard"],
			]);
			expect(built.facts.map((fact) => fact.id)).not.toContain("alice-pref");
			for (const attempt of [
				() => service.generate("alice", { title: "x", factIds: ["bob-fact"], repositoryIds: [] }),
				() => service.generate("bob", { title: "x", factIds: [], repositoryIds: [saved.id] }),
				async () => (await evidence()).delete("bob", saved.id),
			])
				await expect(attempt()).rejects.toMatchObject({ code: "NOT_FOUND" });
			expect((await service.read("bob")).portfolio).toBeNull();
		});

		it("won't let an item claim a source the person doesn't own", async () => {
			const service = await portfolio();
			const result = await service.save("bob", {
				title: "Blake",
				headline: "",
				about: "",
				template: "plain",
				sections: [
					{
						id: "s",
						title: "Experience",
						visible: true,
						items: [{ id: "i", title: "", text: "Typed", link: "", source: { kind: "fact", id: "alice-fact" } }],
					},
				],
			});
			expect(result.portfolio?.sections[0]?.items[0]?.source).toEqual({ kind: "typed", id: "" });
		});

		it("remembers which project a fact came from, and takes only the person's own project", async () => {
			const { evidenceService } = await import("./evidence/service");
			const { careerService } = await import("./career/service");
			const repository = await evidenceService.save("alice", {
				url: "https://github.com/avery-example/ledger",
				description: "A synthetic ledger tool",
				languages: ["TypeScript"],
				topics: [],
				readme: "",
			});
			const about = (text: string) => ({
				applicationId: null,
				text,
				category: "accomplishment" as const,
				source: { kind: "repository" as const, id: repository.id, quote: text },
			});

			const first = await careerService.saveFact("alice", about("Wrote the import step"));
			if (!first) throw new Error("The fact was not saved.");
			expect(first.source).toMatchObject({ kind: "repository", id: repository.id });
			await expect(careerService.saveFact("bob", about("Wrote the import step"))).rejects.toMatchObject({
				code: "NOT_FOUND",
			});

			// Forgetting one sentence keeps it forgotten, and still lets another about the same project be added.
			await careerService.forgetFact("alice", first.id);
			expect(await careerService.saveFact("alice", about("Wrote the import step"))).toBeNull();
			expect(await careerService.saveFact("alice", about("Added the export step"))).not.toBeNull();
		});

		it("refuses to read GitHub while the operator has it switched off", async () => {
			const fetcher = vi.fn();
			await expect((await evidence()).readFromGithub("alice", repository.url, fetcher)).rejects.toMatchObject({
				code: "FORBIDDEN",
			});
			expect(fetcher).not.toHaveBeenCalled();
		});
	});

	describe("readiness", () => {
		const service = async () => (await import("./readiness/service")).readinessService;

		it("gathers the person's own applications, dates and fit gaps, with their own links", async () => {
			const db = fixture.db as NonNullable<typeof fixture.db>;
			await db.insert(tables.careerArtifact).values({
				id: "fit",
				userId: "alice",
				applicationId: "alice-app",
				title: "Fit",
				data: {
					kind: "fit",
					headline: "",
					summary: "",
					requirements: [
						{ text: "SQL window functions", origin: "posting", status: "missing", evidence: "", factIds: [] },
					],
					checks: [],
					ask: null,
				},
				evidence: { factIds: [], storyIds: [] },
				inputVersion: "1",
			});
			await db.insert(tables.jobListingState).values({ userId: "alice", listingId: "l1", state: "saved" });
			const readiness = await service();
			await readiness.addResource("alice", {
				skill: "SQL window functions",
				url: "https://example.test/lesson",
				note: "",
			});
			const overview = await readiness.overview("alice", now);
			expect(overview.applications).toMatchObject([{ id: "alice-app", earlyCareer: true }]);
			expect(overview.deadlines.map((entry) => [entry.kind, entry.date])).toEqual([
				["application", "2026-12-04"],
				["saved-listing", "2026-12-10"],
			]);
			expect(overview.gaps).toMatchObject([
				{ skill: "SQL window functions", applications: [{ id: "alice-app" }], resources: [{ done: false }] },
			]);
			const other = await readiness.overview("bob", now);
			expect(other.gaps).toEqual([]);
			expect(other.deadlines).toEqual([]);
			const resource = overview.gaps[0]?.resources[0]?.id as string;
			await expect(readiness.setResourceDone("bob", resource, true)).rejects.toMatchObject({ code: "NOT_FOUND" });
			await expect(readiness.deleteResource("bob", resource)).rejects.toMatchObject({ code: "NOT_FOUND" });
		});
	});

	describe("credits", () => {
		const request = (id: string, action: string, isLocal = false) => ({
			id,
			userId: "alice",
			operationId: id,
			action: action as never,
			providerId: "p",
			label: "p",
			provider: "openai",
			model: "m",
			isLocal,
			createdAt: now,
		});

		it("weighs requests by kind, ignores local ones, and refuses past the month's number", async () => {
			const { assertWithinCredits, readCredits } = await import("./ai/credits");
			// The service takes the app's schema-typed database; this test one is the same tables without the typing.
			const db = fixture.db as unknown as Parameters<typeof assertWithinCredits>[0] & NonNullable<typeof fixture.db>;
			await db
				.insert(tables.aiRequest)
				.values([request("a", "tailor-resume"), request("b", "improve"), request("c", "practice", true)]);
			expect(await readCredits("alice", now)).toMatchObject({ allowance: null, used: 4 });
			expect((await readCredits("bob", now)).used).toBe(0);
			expect((await readCredits("alice", days(40))).used).toBe(0);
			// With no number set, nothing is refused.
			await expect(assertWithinCredits(db, "alice", "practice", false, now)).resolves.toBeUndefined();
			fixture.env["AI_CREDITS_PER_MONTH"] = 7;
			await expect(assertWithinCredits(db, "alice", "tailor-resume", false, now)).resolves.toBeUndefined();
			await expect(assertWithinCredits(db, "alice", "practice", false, now)).rejects.toMatchObject({
				code: "TOO_MANY_REQUESTS",
				data: { reason: "ai-credits" },
			});
			await expect(assertWithinCredits(db, "alice", "practice", true, now)).resolves.toBeUndefined();
		});
	});

	it("includes the records in the person's export and removes them with the account", async () => {
		const { exportWorkspaceData } = await import("./auth/workspace-export");
		const updates = (await import("./status-signals/service")).statusSignalService;
		const outreach = (await import("./outreach/service")).outreachService;
		const employers = (await import("./employers/service")).employerService;
		await updates.read("alice", "We would like to invite you to an interview. Northwind", now);
		const { id } = await outreach.addContact(
			"alice",
			{ name: "R", role: "", company: "N", email: "r@n.test", emailSource: "card", confirmed: true },
			now,
		);
		await outreach.createDraft("alice", { contactId: id, applicationId: null, factIds: [] });
		await outreach.setSuppressed("alice", id, true);
		await employers.saveNote("alice", { key: "northwind", note: "n", isStartup: false });
		await (
			await import("./portfolio/service")
		).portfolioService.generate("alice", {
			title: "A",
			factIds: [],
			repositoryIds: [],
		});
		await (
			await import("./evidence/service")
		).evidenceService.save(
			"alice",
			{ url: "https://github.com/avery/ledger", description: "", languages: [], topics: [], readme: "" },
			now,
		);
		await (
			await import("./readiness/service")
		).readinessService.addResource("alice", {
			skill: "SQL",
			url: "https://example.test",
			note: "",
		});
		await (await import("./applications/queue")).applyQueue.add("alice", ["alice-app"], now);
		const { assistantAccess } = await import("./assistant-access/service");
		await assistantAccess.save("alice", await assistantAccess.policy("alice"));
		await assistantAccess.record("alice", { name: "read_resume", category: "read", outcome: "ok", method: "apiKey" });

		await pool.query(`insert into team (id, owner_id, name) values ('t1', 'alice', 'Club')`);
		await pool.query(`insert into team_member (team_id, user_id, role) values ('t1', 'alice', 'owner')`);
		await pool.query(
			`insert into team_shared_application (team_id, user_id, application_id) values ('t1', 'alice', 'alice-app')`,
		);
		await pool.query(`insert into team_resource (id, team_id, user_id, title) values ('r1', 't1', 'alice', 'Guide')`);
		await pool.query(
			`insert into team_review (id, team_id, requester_id, kind, title, lines, state, due_on) values ('v1', 't1', 'alice', 'resume', 'R', '[]', 'requested', '2026-12-01')`,
		);
		await pool.query(
			`insert into team_review_comment (id, review_id, user_id, body) values ('c1', 'v1', 'alice', 'b')`,
		);
		await pool.query(`insert into team_event (id, team_id, user_id, action) values ('e1', 't1', 'alice', 'created')`);

		await pool.query(`insert into autopilot_settings (user_id, enabled) values ('alice', true)`);
		await pool.query(
			`insert into autopilot_item (id, user_id, listing_id, application_id, state, why) values ('ap1', 'alice', 'l1', 'alice-app', 'ready', '{}')`,
		);
		await pool.query(
			`insert into saved_search (id, user_id, name, query, notify) values ('s1', 'alice', 'Analyst', '{}', 'instant')`,
		);
		await pool.query(`insert into job_listing_state (user_id, listing_id, state) values ('alice', 'l2', 'hidden')`);
		await pool.query(`insert into listing_alert (user_id, listing_id, batch_key) values ('alice', 'l1', 'run1')`);
		await pool.query(
			`insert into autopilot_send (id, user_id, item_id, application_id, to_address, subject, payload_hash, sent_at) values ('s-1', 'alice', 'ap1', 'alice-app', 'jobs@northwind.test', 'Application', 'h', now())`,
		);
		await pool.query(
			`insert into mail_connection (user_id, address, access_token) values ('alice', 'alice@example.test', 'sealed-token')`,
		);
		await pool.query(
			`insert into push_subscription (id, user_id, kind, target, label) values ('p1', 'alice', 'expo', 'ExponentPushToken[secret-device]', 'Phone')`,
		);

		const exported = await exportWorkspaceData("alice");
		for (const [key, rows] of Object.entries(exported)) expect(rows.length, key).toBeGreaterThan(0);
		expect(JSON.stringify(exported)).not.toMatch(
			/userId|emailHash|approvedHash|fingerprint|sealed-token|payloadHash|secret-device/,
		);
		for (const rows of Object.values(await exportWorkspaceData("bob"))) expect(rows).toEqual([]);

		await pool.query(`delete from "user" where id = 'alice'`);
		for (const table of [
			"employer_note",
			"status_signal",
			"outreach_contact",
			"outreach_draft",
			"outreach_approval",
			"outreach_suppression",
			"portfolio",
			"evidence_repository",
			"skill_resource",
			"apply_queue_item",
			"apply_queue_event",
			"assistant_policy",
			"assistant_activity",
			"team",
			"team_member",
			"team_shared_application",
			"team_resource",
			"team_review",
			"team_review_comment",
			"team_event",
			"autopilot_settings",
			"autopilot_item",
			"saved_search",
			"job_listing_state",
			"listing_alert",
			"autopilot_send",
			"mail_connection",
			"push_subscription",
		])
			expect((await pool.query(`select count(*)::int as n from ${table}`)).rows[0], table).toEqual({ n: 0 });
	});
});
