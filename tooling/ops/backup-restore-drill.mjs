import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool } from "pg";

// A LOCAL drill with synthetic data: apply every migration to a scratch database, load representative rows, dump it
// with pg_dump (custom format), restore into a second database with pg_restore, and compare table by table. It proves
// the dump and restore procedure and the schema's restorability on this machine's PostgreSQL. It does not validate a
// production environment, managed backups, point-in-time recovery or object storage. docs/operations.md.
//
// Usage: node tooling/ops/backup-restore-drill.mjs   (env: DRILL_CONTAINER = a running postgres container name,
//        DRILL_ADMIN_URL = postgresql://postgres:postgres@127.0.0.1:55901/postgres)

const container = process.env.DRILL_CONTAINER ?? "lol-pg-test";
const adminUrl = new URL(process.env.DRILL_ADMIN_URL ?? "postgresql://postgres:postgres@127.0.0.1:55901/postgres");
if (!["localhost", "127.0.0.1", "[::1]"].includes(adminUrl.hostname))
	throw new Error("The drill only runs against a local database.");
const withDb = (name) => {
	const url = new URL(adminUrl);
	url.pathname = `/${name}`;
	return url.href;
};
const SRC = "drill_source";
const DST = "drill_restored";
const root = resolve(import.meta.dirname, "../..");

const admin = new Pool({ connectionString: adminUrl.href, max: 1 });
for (const name of [SRC, DST]) {
	await admin.query(`DROP DATABASE IF EXISTS ${name}`);
	await admin.query(`CREATE DATABASE ${name}`);
}
await admin.end();

const source = new Pool({ connectionString: withDb(SRC), max: 2 });
const migrations = readdirSync(resolve(root, "migrations"), { withFileTypes: true })
	.filter((entry) => entry.isDirectory() && /^\d+_/.test(entry.name))
	.map((entry) => entry.name)
	.sort();
for (const directory of migrations)
	await source.query(readFileSync(resolve(root, "migrations", directory, "migration.sql"), "utf8"));
console.log(`Applied ${migrations.length} migrations to ${SRC}.`);

// Synthetic data only: invented people, invented companies, no real documents.
await source.query(`insert into "user"(id,name,email,username,display_username,timezone) values
	('u1','Alice Example','alice@example.test','alice','alice','Europe/Berlin'),
	('u2','Bob Example','bob@example.test','bob','bob','UTC')`);
for (let i = 0; i < 200; i++) {
	await source.query(
		`insert into application(id,user_id,company,role,job_description,opportunity_kind,target_country,deadline,salary_detail,intake,tags)
		 values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
		[
			`a${i}`,
			i % 2 ? "u1" : "u2",
			`Example Co ${i}`,
			`Role ${i}`,
			`Synthetic posting ${i}: ${"x".repeat(200)} ünïcödé 日本語`,
			i % 5 === 0 ? "internship" : "job",
			i % 3 === 0 ? "DE" : null,
			i % 4 === 0 ? "2027-03-01" : null,
			i % 4 === 0 ? JSON.stringify({ min: 1200, max: null, currency: "EUR", period: "month" }) : null,
			JSON.stringify({
				version: 1,
				method: "pasted",
				sourceId: "manual",
				originalText: `Synthetic ${i}`,
				originalTruncated: false,
				capturedAt: "2026-11-18T10:00:00Z",
				urlStatus: "none",
			}),
			["synthetic", `n${i % 7}`],
		],
	);
}
await source.query(
	`insert into subscription(user_id,plan_id,status,provider,provider_subscription_id,last_event_at) values ('u1','extended','active','fixture','sub_1','2026-11-18T10:00:00Z')`,
);
await source.query(
	`insert into billing_event(id,provider,event_id,type,user_id,occurred_at,outcome) values ('be1','fixture','e1','subscription.updated','u1','2026-11-18T10:00:00Z','applied')`,
);
for (let i = 0; i < 50; i++)
	await source.query(
		`insert into ai_request(id,user_id,operation_id,action,provider_id,label,provider,model) values ($1,'u1',$2,'assistant','p','Test','openai','m')`,
		[`r${i}`, `op${i}`],
	);

const tables = (
	await source.query(`select tablename from pg_tables where schemaname='public' order by tablename`)
).rows.map((r) => r.tablename);
async function fingerprint(pool) {
	const out = {};
	for (const table of tables) {
		const { rows } = await pool.query(
			`select count(*)::int as n, coalesce(md5(string_agg(t::text, '|' order by t::text)), '') as h from "${table}" t`,
		);
		out[table] = rows[0];
	}
	return out;
}
const before = await fingerprint(source);
await source.end();

const dump = execFileSync("docker", ["exec", container, "pg_dump", "-U", "postgres", "-Fc", SRC], {
	maxBuffer: 512 * 1024 * 1024,
});
console.log(`Dump: ${dump.length} bytes, sha256 ${createHash("sha256").update(dump).digest("hex").slice(0, 16)}…`);
execFileSync(
	"docker",
	["exec", "-i", container, "pg_restore", "-U", "postgres", "-d", DST, "--no-owner", "--exit-on-error"],
	{ input: dump, maxBuffer: 512 * 1024 * 1024 },
);
console.log(`Restored into ${DST}.`);

const target = new Pool({ connectionString: withDb(DST), max: 2 });
const after = await fingerprint(target);
let mismatches = 0;
for (const table of tables) {
	const same = before[table].n === after[table].n && before[table].h === after[table].h;
	if (!same) {
		mismatches++;
		console.log(`MISMATCH ${table}: ${JSON.stringify(before[table])} vs ${JSON.stringify(after[table])}`);
	}
}
const populated = tables.filter((t) => before[t].n > 0);
console.log(`Compared ${tables.length} tables (${populated.length} with rows); mismatches: ${mismatches}.`);

// The restored database must still behave: constraints, cascades and the representative reads.
const checks = [];
const check = async (name, fn) => {
	try {
		checks.push([name, await fn()]);
	} catch (error) {
		checks.push([name, `FAILED: ${error.message}`]);
	}
};
await check("intake details survive", async () =>
	(
		await target.query(
			`select count(*)::int n from application where opportunity_kind='internship' and intake->>'method'='pasted' and target_country is not null`,
		)
	).rows[0].n > 0
		? "ok"
		: "no rows",
);
await check("unique idempotency key still enforced", async () => {
	try {
		await target.query(
			`insert into billing_event(id,provider,event_id,type,occurred_at,outcome) values ('be2','fixture','e1','x',now(),'x')`,
		);
		return "NOT enforced";
	} catch {
		return "ok";
	}
});
await check("foreign key cascade still works", async () => {
	await target.query(`delete from "user" where id='u1'`);
	return (await target.query(`select count(*)::int n from subscription where user_id='u1'`)).rows[0].n === 0
		? "ok"
		: "orphan";
});
await target.end();
for (const [name, result] of checks) console.log(`  ${result === "ok" ? "✓" : "✗"} ${name}: ${result}`);

const admin2 = new Pool({ connectionString: adminUrl.href, max: 1 });
for (const name of [SRC, DST]) await admin2.query(`DROP DATABASE IF EXISTS ${name}`);
await admin2.end();
const failed = mismatches > 0 || checks.some(([, result]) => result !== "ok");
console.log(failed ? "DRILL FAILED" : "DRILL PASSED (local, synthetic data)");
process.exit(failed ? 1 : 0);
