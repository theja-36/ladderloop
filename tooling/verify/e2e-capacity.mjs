#!/usr/bin/env node
// Runs the browser suite once and records what the machine and the database were doing while it ran, so that a failure
// under parallelism can be assigned to "the host was out of capacity" or "the application leaked or exhausted
// connections" with numbers instead of a guess.
//
//   TEST_DB_ADMIN_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/postgres node tooling/verify/e2e-capacity.mjs [playwright args]
//
// Every 2 seconds it samples: 1-minute load average against the CPU count, swap in use, free memory, and for the
// disposable e2e database the number of connections by state (active, idle, idle in transaction), how many are waiting
// on a lock, and the age of the oldest open transaction. It also counts connection-timeout lines in the server output.
// It prints one summary. It starts no soak: one run, then it stops.
import { spawn, execFileSync } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import { cpus, loadavg } from "node:os";
import { Pool } from "pg";
import { databaseName, databaseUrl } from "../dev/test-db.mjs";

const pool = new Pool({ connectionString: databaseUrl("postgres"), max: 1 });
const e2eDatabase = databaseName("e2e");
const samples = [];
const longTransactions = new Map();
const sample = async () => {
	let swapUsedMb = null;
	try {
		const out = execFileSync("sysctl", ["-n", "vm.swapusage"], { encoding: "utf8" });
		swapUsedMb = Number(/used = ([\d.]+)M/.exec(out)?.[1] ?? Number.NaN);
	} catch {}
	let database = {};
	try {
		const { rows } = await pool.query(
			`select coalesce(state, 'none') as state, count(*)::int as n,
			        count(*) filter (where wait_event_type = 'Lock')::int as waiting,
			        coalesce(max(extract(epoch from (now() - xact_start))) filter (where xact_start is not null), 0)::float as oldest_tx_s
			   from pg_stat_activity where datname = $1 group by 1`,
			[e2eDatabase],
		);
		database = Object.fromEntries(rows.map((row) => [row.state, row]));
	} catch {}
	try {
		// Keep the oldest transaction seen for each backend, with its state, kind and query, so a long one is named.
		const { rows } = await pool.query(
			`select pid, backend_type, coalesce(state, 'none') as state,
			        round(extract(epoch from (now() - xact_start))::numeric, 1)::float as seconds,
			        left(regexp_replace(query, '\\s+', ' ', 'g'), 110) as query
			   from pg_stat_activity where datname = $1 and xact_start is not null and now() - xact_start > interval '3 seconds'`,
			[e2eDatabase],
		);
		for (const row of rows) {
			const seen = longTransactions.get(row.pid);
			if (!seen || row.seconds > seen.seconds) longTransactions.set(row.pid, row);
		}
	} catch {}
	samples.push({ load: loadavg()[0], swapUsedMb, database });
};

const args = process.argv.slice(2);
mkdirSync("node_modules/.cache", { recursive: true });
const output = createWriteStream("node_modules/.cache/e2e-capacity.log");
const child = spawn("pnpm", ["test:e2e:local", ...args], { env: process.env, stdio: ["ignore", "pipe", "pipe"] });
let timeouts = 0;
let tail = "";
for (const stream of [child.stdout, child.stderr])
	stream.on("data", (chunk) => {
		const text = chunk.toString();
		output.write(chunk);
		timeouts += (text.match(/connection timeout/gi) ?? []).length;
		tail = (tail + text).slice(-6000);
	});
const timer = setInterval(() => void sample(), 2000);
const code = await new Promise((resolve) => child.on("close", resolve));
output.end();
clearInterval(timer);
await pool.end();

const STATES = ["active", "idle", "idle in transaction"];
const max = (values) => values.reduce((a, b) => Math.max(a, b ?? 0), 0);
const stateMax = (state, key = "n") => max(samples.map((s) => s.database[state]?.[key]));
const summary = {
	exitCode: code,
	workerArgs: args.filter((arg) => arg.startsWith("--workers")),
	cpuCount: cpus().length,
	samples: samples.length,
	loadAverage1m: { max: Math.round(max(samples.map((s) => s.load)) * 10) / 10 },
	swapUsedMb: { max: max(samples.map((s) => s.swapUsedMb)) },
	database: {
		maxActive: stateMax("active"),
		maxIdle: stateMax("idle"),
		maxIdleInTransaction: stateMax("idle in transaction"),
		maxWaitingOnLock: max(STATES.map((state) => stateMax(state, "waiting"))),
		longestOpenTransactionSeconds: Math.round(max(STATES.map((state) => stateMax(state, "oldest_tx_s")))),
	},
	connectionTimeoutLinesInServerOutput: timeouts,
	transactionsOpenOverThreeSeconds: [...longTransactions.values()].sort((a, b) => b.seconds - a.seconds).slice(0, 8),
	// eslint-disable-next-line no-control-regex
	playwrightSummary: /\d+ (passed|failed)[^\n]*/.exec(tail.replaceAll(/\u001b\[[0-9;]*m/g, ""))?.[0] ?? "see output",
};
console.log(`\nE2E CAPACITY SUMMARY ${JSON.stringify(summary, null, 2)}`);
process.exit(code ?? 1);
