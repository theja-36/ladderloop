import { randomUUID } from "node:crypto";
import { createReadStream, readFileSync } from "node:fs";
import { readdir as listMigrations, readFile as readMigration } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRouterClient } from "@orpc/server";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as tables from "@reactive-resume/db/schema";

const fixture = vi.hoisted(() => ({ db: undefined as ReturnType<typeof drizzle> | undefined }));
vi.mock("@reactive-resume/db/client", () => ({
	get db() {
		return fixture.db;
	},
}));
vi.mock("@reactive-resume/env/server", () => ({
	env: {
		APP_URL: "http://localhost:3000",
		AUTH_SECRET: "isolated-sponsors-secret-at-least-32-characters-long",
		DATABASE_URL: "unused",
		STORAGE_BACKEND: "local",
		FLAG_ENABLE_SAMPLE_LISTINGS: false,
		FLAG_ENABLE_JOB_SOURCE_FETCH: false,
		FLAG_DISABLE_API_RATE_LIMIT: true,
		DIGEST_EMAIL_MODE: "off",
	},
}));

const databaseUrl = process.env.INTEGRATIONS_TEST_DATABASE_URL ?? process.env.COVER_LETTER_TEST_DATABASE_URL;
const FILE = new URL("fixtures/synthetic-register.csv", import.meta.url);

const BODY =
	"We are a fictional studio building small tools for neighbourhood libraries. You will plan work with a friendly team, write clear notes and test what you build. ".repeat(
		4,
	);

describe.skipIf(!databaseUrl)("Sponsor registers: import, lookup and listing evidence", () => {
	let pool: Pool;
	let admin: Pool;
	let importer: typeof import("@reactive-resume/db/sponsor-register-import");
	let sponsors: typeof import("./router").sponsorsRouter;
	let discover: typeof import("../listings/router").listingsRouter;
	const namespace = `sponsors_${randomUUID().replaceAll("-", "")}`;
	const getDb = () => {
		if (!fixture.db) throw new Error("Fixture unavailable");
		return fixture.db;
	};
	const ctx = (userId: string) =>
		({
			locale: "en-US",
			reqHeaders: new Headers(),
			authentication: { user: { id: userId }, method: "session", permissions: ["read", "write", "delete"] },
		}) as never;
	const lookup = (company: string, country?: string) =>
		createRouterClient(sponsors, { context: ctx("alice") }).lookup({ company, ...(country ? { country } : {}) });
	const load = (path: URL | string = FILE, meta: Parameters<typeof importer.importSponsorRegister>[3] = {}) =>
		importer.importSponsorRegister(
			getDb() as never,
			importer.gbWorkersImporter,
			createReadStream(path, { encoding: "utf8" }),
			{ registerDate: "2026-12-01", ...meta },
		);
	const lines = async () =>
		(await pool.query("SELECT * FROM sponsor_register_entry ORDER BY organisation, route")).rows;

	beforeAll(async () => {
		admin = new Pool({ connectionString: databaseUrl });
		await admin.query(`CREATE SCHEMA ${namespace}`);
		pool = new Pool({
			connectionString: databaseUrl,
			max: 4,
			application_name: namespace,
			options: `-c search_path=${namespace}`,
		});
		fixture.db = drizzle({ client: pool });
		const migrations = new URL("../../../../../migrations/", import.meta.url);
		for (const name of (await listMigrations(migrations)).filter((entry) => /^\d+_/.test(entry)).sort())
			await pool.query(
				(await readMigration(new URL(`${name}/migration.sql`, migrations), "utf8")).replaceAll('"public".', ""),
			);
		importer = await import("@reactive-resume/db/sponsor-register-import");
		sponsors = (await import("./router")).sponsorsRouter;
		discover = (await import("../listings/router")).listingsRouter;
	}, 60_000);
	afterAll(async () => {
		await pool?.end();
		await admin?.query(`DROP SCHEMA IF EXISTS ${namespace} CASCADE`);
		await admin?.end();
	});
	beforeEach(async () => {
		await pool.query("DELETE FROM sponsor_register_entry");
		await pool.query("DELETE FROM sponsor_register_import");
		await getDb().delete(tables.jobListing);
		await getDb().delete(tables.jobSource);
		await getDb().delete(tables.user);
		await getDb().delete(tables.releasedUsername);
		await getDb()
			.insert(tables.user)
			.values(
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

	describe("import", () => {
		it("reads the Home Office columns, drops duplicates, rejects malformed rows and reports counts", async () => {
			const report = await load();
			expect(report).toMatchObject({
				market: "GB",
				rowsRead: 11,
				imported: 8,
				duplicates: 1,
				rejected: 2,
				rejectedByReason: { "column-count": 1, "missing-name": 1 },
				replaced: 0,
			});
			expect(report.rejectedLines.map((entry) => entry.reason).toSorted()).toEqual(["column-count", "missing-name"]);
			const rows = await lines();
			expect(rows).toHaveLength(8);
			const widgets = rows.filter((row) => row.organisation === "Northern Widgets Ltd");
			expect(widgets.map((row) => row.route)).toEqual([
				"Global Business Mobility - Senior or Specialist Worker",
				"Skilled Worker",
			]);
			expect(widgets[1]).toMatchObject({
				market: "GB",
				organisation_norm: "northern widgets",
				town: "Leeds",
				county: "West Yorkshire",
				licence_type: "Worker",
				rating: "A",
				import_batch_id: report.batchId,
			});
			expect(widgets[1].register_date.toISOString().slice(0, 10)).toBe("2026-12-01");
			const quoted = rows.find((row) => row.organisation.startsWith("Harbour"));
			expect(quoted.organisation).toBe('Harbour "Quote" Analytics Plc');
			expect(rows.find((row) => row.organisation.startsWith("Bront"))).toMatchObject({
				licence_type: "Temporary Worker",
				organisation_norm: "bronte fen and sons",
			});
		});

		it("reads the US LCA file: certified H-1B rows only, employer fields only, one line per employer and place", async () => {
			// Synthetic rows in the DOL record layout, with contact columns that must never be read or stored.
			const header =
				"CASE_NUMBER,CASE_STATUS,VISA_CLASS,JOB_TITLE,EMPLOYER_NAME,EMPLOYER_CITY,EMPLOYER_STATE,EMPLOYER_POC_EMAIL,AGENT_ATTORNEY_LAST_NAME";
			const rows = [
				"I-1,Certified,H-1B,Data Analyst,Fictional Harbor Inc,Austin,TX,poc-secret@harbor.test,Secretname",
				"I-2,Certified - Withdrawn,H-1B,Engineer,Fictional Harbor Inc,Austin,TX,poc-secret@harbor.test,Secretname",
				"I-3,Denied,H-1B,Analyst,Denied Only LLC,Boston,MA,x@denied.test,Other",
				"I-4,Withdrawn,H-1B,Analyst,Withdrawn Only LLC,Boston,MA,x@w.test,Other",
				"I-5,Certified,E-3 Australian,Designer,Kanga Studio LLC,Seattle,WA,x@k.test,Other",
				",Certified,H-1B,Analyst,,Boston,MA,,",
			];
			const report = await importer.importSponsorRegister(
				getDb() as never,
				importer.usLcaImporter,
				(async function* () {
					yield [header, ...rows].join("\n");
				})(),
				{ registerDate: "2026-06-30" },
			);
			expect(report).toMatchObject({ market: "US", imported: 2, duplicates: 1, skipped: 2, rejected: 1 });
			const stored = await lines();
			expect(stored.map((row) => [row.organisation, row.town, row.county, row.route])).toEqual([
				["Fictional Harbor Inc", "Austin", "TX", "H-1B"],
				["Kanga Studio LLC", "Seattle", "WA", "E-3 Australian"],
			]);
			expect(JSON.stringify(stored)).not.toMatch(/secret|Secretname/i);
			const found = await lookup("Fictional Harbor", "US");
			expect(found).toMatchObject({ registerAvailable: true, listed: true });
			expect(found.statement).toMatch(/certified H-1B labor condition application, in Austin/);
			expect(found.statement).toMatch(/not a visa approval/);
			expect((await lookup("Denied Only", "US")).listed).toBe(false);
			// A file that is not the LCA layout changes nothing.
			await expect(
				importer.importSponsorRegister(
					getDb() as never,
					importer.usLcaImporter,
					(async function* () {
						yield "Organisation Name,Town/City\nAcme,Leeds";
					})(),
				),
			).rejects.toThrow(/LCA disclosure file/);
			expect(await lines()).toHaveLength(2);
		});

		it("reads the Dutch IND work register and the Irish permits list, each as its own market", async () => {
			const text = (body: string) =>
				(async function* () {
					yield body;
				})();
			const nl = await importer.importSponsorRegister(
				getDb() as never,
				importer.nlWorkImporter,
				text(
					"Organisation,KVK (Chamber of Commerce) number\nFictional Bakery B.V.,12345678\nKanaal Data B.V.,87654321",
				),
				{ registerDate: "2026-12-01" },
			);
			expect(nl).toMatchObject({ market: "NL", imported: 2 });
			const ie = await importer.importSponsorRegister(
				getDb() as never,
				importer.ieEmploymentPermitsImporter,
				text("Employer Name,Permits Issued Jan,Permits Issued Feb,Total\nFictional Clinic Limited,2,1,3\nTotal,2,1,3"),
				{ registerDate: "2026-11-30" },
			);
			expect(ie).toMatchObject({ market: "IE", imported: 1, skipped: 1, rejected: 0 });

			const dutch = await lookup("Fictional Bakery BV", "NL");
			expect(dutch).toMatchObject({ registerAvailable: true, listed: true });
			expect(dutch.statement).toMatch(/Dutch IND public register of recognised sponsors \(work\)/);
			const irish = await lookup("Fictional Clinic Ltd", "IE");
			expect(irish).toMatchObject({ listed: true });
			expect(irish.statement).toMatch(/3 employment permits issued/);
			expect(irish.statement).toMatch(/say nothing about this job/);
			// Markets stay apart: a Dutch sponsor is not an Irish one.
			expect((await lookup("Fictional Bakery BV", "IE")).listed).toBe(false);
			for (const result of [dutch, irish])
				expect(result.statement).not.toMatch(/will sponsor|sponsors visas|can sponsor you/i);
		});

		it("is idempotent: importing the same file again replaces the previous batch with the same rows", async () => {
			const first = await load();
			const before = (await lines()).map(({ id: _id, import_batch_id: _batch, imported_at: _at, ...rest }) => rest);
			const second = await load();
			expect(second.batchId).not.toBe(first.batchId);
			expect(second).toMatchObject({ imported: 8, replaced: 8 });
			const after = (await lines()).map(({ id: _id, import_batch_id: _batch, imported_at: _at, ...rest }) => rest);
			expect(after).toEqual(before);
			expect(new Set((await lines()).map((row) => row.import_batch_id))).toEqual(new Set([second.batchId]));
		});

		it("leaves the previous batch untouched when a new file is refused, and keeps markets apart", async () => {
			await load();
			await pool.query(
				"INSERT INTO sponsor_register_entry (id, market, register_name, organisation, organisation_norm, source_url) VALUES ('us1', 'US', 'US register', 'Fictional Inc', 'fictional', 'https://example.test/us')",
			);
			const notRegister = new URL("fixtures/not-a-register.csv", import.meta.url);
			await expect(load(notRegister)).rejects.toThrow(/does not look like the UK register/);
			// Header only: nothing to import, so the old register is kept rather than emptied.
			await expect(
				importer.importSponsorRegister(
					getDb() as never,
					importer.gbWorkersImporter,
					(async function* () {
						yield "Organisation Name,Town/City,County,Type & Rating,Route\n";
					})(),
				),
			).rejects.toThrow(/empty one/);
			// Mostly malformed: a different file or a broken export.
			await expect(
				importer.importSponsorRegister(
					getDb() as never,
					importer.gbWorkersImporter,
					(async function* () {
						yield "Organisation Name,Town/City,County,Type & Rating,Route\nA Ltd,x,y,Worker (A rating),Skilled Worker\n";
						yield Array.from({ length: 40 }, (_, i) => `Broken ${i}\n`).join("");
					})(),
				),
			).rejects.toThrow(/malformed/);
			expect(await lines()).toHaveLength(9);
			expect((await lines()).filter((row) => row.market === "GB")).toHaveLength(8);
		});

		it("streams: the same result however the bytes arrive, including a multi-byte character split across chunks", async () => {
			const text = (await import("node:fs")).readFileSync(FILE);
			const chunks = (function* () {
				for (let i = 0; i < text.length; i += 7) yield text.subarray(i, i + 7);
			})();
			const report = await importer.importSponsorRegister(
				getDb() as never,
				importer.gbWorkersImporter,
				chunks as never,
				{
					registerDate: "2026-12-01",
				},
			);
			expect(report).toMatchObject({ imported: 8, duplicates: 1, rejected: 2 });
			expect((await lines()).some((row) => row.organisation.startsWith("Brontë, Fen"))).toBe(true);
		});

		it("refuses a source link that is not https and a bad date", async () => {
			await expect(load(FILE, { sourceUrl: "http://example.test" })).rejects.toThrow(/https/);
			await expect(load(FILE, { registerDate: "01/12/2026" })).rejects.toThrow(/date/);
		});
	});

	describe("operator screen", () => {
		const upload = (name: string, path: URL = FILE) => new File([readFileSync(path)], name, { type: "text/csv" });
		const ops = () => createRouterClient(sponsors, { context: ctx("ops") });
		const addOps = () =>
			getDb().insert(tables.user).values({
				id: "ops",
				name: "Ops Person",
				email: "ops@example.test",
				emailVerified: true,
				username: "ops",
				displayUsername: "ops",
				role: "admin",
			});

		it("refuses every admin action to an ordinary account and to an API key, and changes nothing", async () => {
			await addOps();
			const alice = createRouterClient(sponsors, { context: ctx("alice") });
			await expect(alice.admin.view({})).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(
				alice.admin.import({ market: "GB", file: upload("register.csv"), dryRun: false }),
			).rejects.toMatchObject({ code: "FORBIDDEN" });
			await expect(alice.admin.remove({ market: "GB" })).rejects.toMatchObject({ code: "FORBIDDEN" });
			const viaKey = createRouterClient(sponsors, {
				context: {
					locale: "en-US",
					reqHeaders: new Headers(),
					authentication: { user: { id: "ops" }, method: "apiKey", permissions: ["read", "write", "delete"] },
				} as never,
			});
			await expect(
				viaKey.admin.import({ market: "GB", file: upload("register.csv"), dryRun: false }),
			).rejects.toMatchObject({
				code: "FORBIDDEN",
			});
			expect(await lines()).toHaveLength(0);
		});

		it("checks a file without changing anything, then imports it, records the import and shows the register", async () => {
			await addOps();
			const check = await ops().admin.import({ market: "GB", file: upload("register.csv"), dryRun: true });
			expect(check).toMatchObject({ dryRun: true, imported: 8, rejected: 2, duplicates: 1 });
			expect(check.sample[0]).toBe("Northern Widgets Ltd");
			expect(await lines()).toHaveLength(0);
			expect((await ops().admin.view({})).imports).toHaveLength(0);

			const done = await ops().admin.import({
				market: "GB",
				file: upload("register.csv"),
				registerDate: "2026-12-01",
				dryRun: false,
			});
			expect(done).toMatchObject({ dryRun: false, imported: 8, replaced: 0 });
			expect(await lines()).toHaveLength(8);
			const view = await ops().admin.view({});
			expect(view.registers.find((register) => register.market === "GB")?.held).toMatchObject({
				lines: 8,
				registerDate: "2026-12-01",
			});
			expect(view.imports[0]).toMatchObject({
				market: "GB",
				fileName: "register.csv",
				imported: 8,
				importedByName: "Ops Person",
			});
			expect(view.registers.map((register) => register.market).toSorted()).toEqual(["GB", "IE", "NL", "US"]);
		});

		it("refuses the wrong file, a non-https link and an unknown market, and keeps the register as it was", async () => {
			await addOps();
			await ops().admin.import({ market: "GB", file: upload("register.csv"), dryRun: false });
			await expect(
				ops().admin.import({
					market: "GB",
					file: upload("other.csv", new URL("fixtures/not-a-register.csv", import.meta.url)),
					dryRun: false,
				}),
			).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await expect(
				ops().admin.import({
					market: "GB",
					file: upload("register.csv"),
					sourceUrl: "http://example.com",
					dryRun: false,
				}),
			).rejects.toMatchObject({ code: "BAD_REQUEST" });
			await expect(
				ops().admin.import({ market: "ZZ", file: upload("register.csv"), dryRun: true }),
			).rejects.toMatchObject({
				code: "BAD_REQUEST",
			});
			expect(await lines()).toHaveLength(8);
		});

		it("removes a register and keeps its import history", async () => {
			await addOps();
			await ops().admin.import({ market: "GB", file: upload("register.csv"), dryRun: false });
			expect(await ops().admin.remove({ market: "GB" })).toEqual({ removed: 8 });
			expect(await lines()).toHaveLength(0);
			const view = await ops().admin.view({});
			expect(view.registers.find((register) => register.market === "GB")?.held).toBeNull();
			expect(view.imports).toHaveLength(1);
			await expect(ops().admin.remove({ market: "GB" })).rejects.toMatchObject({ code: "NOT_FOUND" });
		});
	});

	describe("lookup", () => {
		beforeEach(async () => {
			await load();
		});

		it("finds an exact match after normalising case, punctuation and legal forms, with every route", async () => {
			const found = await lookup("NORTHERN WIDGETS LIMITED");
			expect(found).toMatchObject({
				country: "GB",
				registerAvailable: true,
				listed: true,
				rule: "exact",
				registerName: "UK Register of Licensed Sponsors: Workers",
				registerDate: "2026-12-01",
			});
			expect(found.entries.map((entry) => entry.route)).toEqual([
				"Global Business Mobility - Senior or Specialist Worker",
				"Skilled Worker",
			]);
			expect(found.statement).toContain("The UK register of licensed sponsors lists an organisation with this name:");
			expect(found.statement).toContain("Skilled Worker route, A-rated, in Leeds");
			expect(found.statement).toContain(
				"Being on the register does not mean this job can be sponsored; ask the employer.",
			);
		});

		it("matches the same words in another order, and treats only a spacing difference as a name to check", async () => {
			expect(await lookup("Data Leeds Ltd")).toMatchObject({ listed: true, rule: "token-set" });
			const spaced = await lookup("McDonalds Fictional");
			expect(spaced).toMatchObject({ listed: false, rule: "compact" });
			expect(spaced.statement).toContain("similarly spelled name");
			expect(spaced.statement).toContain("check before relying on it");
		});

		it("never maps one organisation to a different one", async () => {
			for (const name of [
				"Apple Ltd",
				"Apple Tree",
				"Northern Widgets Group",
				"Widgets",
				"Leeds Data Services",
				"Northern",
			]) {
				const found = await lookup(name);
				expect(found, name).toMatchObject({ listed: false, rule: null, entries: [] });
				expect(found.statement).toContain("No organisation with this name was found");
				expect(found.statement).toContain("says nothing about whether the job can be sponsored");
			}
			// And the register's own near-miss entry is found only under its own name.
			expect(await lookup("Apple Tree Nursery")).toMatchObject({ listed: true, rule: "exact" });
		});

		it("says nothing either way for a country with no register, and never states that a job sponsors", async () => {
			const found = await lookup("Northern Widgets Ltd", "FR");
			expect(found).toMatchObject({ registerAvailable: false, listed: false, rule: null, entries: [] });
			expect(found.statement).toContain("nothing can be said");
			for (const result of [await lookup("Northern Widgets Ltd"), found, await lookup("Nobody Ltd")])
				expect(result.statement).not.toMatch(/will sponsor|sponsors visas|offers? sponsorship|can sponsor you/i);
		});

		it("lists the imported registers with their date and size", async () => {
			const status = await createRouterClient(sponsors, { context: ctx("alice") }).registers();
			expect(status).toEqual([
				expect.objectContaining({
					country: "GB",
					registerName: "UK Register of Licensed Sponsors: Workers",
					registerDate: "2026-12-01",
					organisations: 7,
					lines: 8,
				}),
			]);
		});
	});

	describe("evidence on listings and the Discover filter", () => {
		const listing = (n: number, company: string, country = "GB") => ({
			externalId: `ext-${n}`,
			title: `Library Assistant ${n}`,
			company,
			kind: "job" as const,
			country,
			city: "Leeds",
			locations: ["Leeds"],
			arrangement: "onsite" as const,
			employmentType: "full-time" as const,
			team: null,
			description: BODY,
			skills: [],
			salary: null,
			postedAt: new Date().toISOString(),
			deadline: null,
			internship: null,
			listingUrl: `https://jobs.example.test/${n}`,
			applyUrl: null,
			sponsorship: [],
			applicantCount: null,
		});
		beforeEach(async () => {
			await load();
			const [source] = await getDb()
				.insert(tables.jobSource)
				.values({ adapter: "greenhouse", boardToken: "t", label: "Board", registryId: "greenhouse-board" })
				.returning();
			const store = await import("../listings/store");
			await store.applyBoardRead(
				getDb() as never,
				{ id: source?.id ?? "", isSample: false },
				[
					listing(1, "Northern Widgets Limited"),
					listing(2, "Apple Ltd"),
					listing(3, "Northern Widgets Limited", "US"),
					listing(4, "Data Leeds Ltd"),
				],
				false,
				new Date(),
			);
		});

		it("puts the register fact in the listing explanation, worded with its source, and nothing for a country without a register", async () => {
			const api = createRouterClient(discover, { context: ctx("alice") });
			const rows = (await pool.query("SELECT id, external_id FROM job_listing")).rows;
			const id = (external: string) => rows.find((row) => row.external_id === external).id;
			const registered = await api.get({ id: id("ext-1") });
			expect(registered.explanation.sponsorRegister).toBe(
				"The UK register of licensed sponsors lists an organisation with this name: Global Business Mobility - Senior or Specialist Worker route, A-rated, in Leeds; Skilled Worker route, A-rated, in Leeds. Being on the register does not mean this job can be sponsored; ask the employer.",
			);
			expect(registered.sponsorRegisters.map((entry) => [entry.match, entry.rule, entry.town])).toEqual([
				["exact", "exact", "Leeds"],
				["exact", "exact", "Leeds"],
			]);
			const notListed = await api.get({ id: id("ext-2") });
			expect(notListed.explanation.sponsorRegister).toContain("No organisation with this name was found");
			expect(notListed.sponsorRegisters).toEqual([]);
			expect((await api.get({ id: id("ext-3") })).explanation.sponsorRegister).toBeNull();
			expect((await api.get({ id: id("ext-4") })).explanation.sponsorRegister).toContain(
				"same words in a different order",
			);
		});

		it("filters Discover by employer on a sponsor register, counting exact and same-words matches only", async () => {
			const api = createRouterClient(discover, { context: ctx("alice") });
			const found = await api.search({
				tab: "search",
				sort: "newest",
				page: 0,
				query: { sponsorship: "registered", unknowns: "exclude" },
			});
			expect(found.items.map((item) => item.title).toSorted()).toEqual(["Library Assistant 1", "Library Assistant 4"]);
		});
	});
});
