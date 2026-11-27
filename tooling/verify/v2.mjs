#!/usr/bin/env node
// One command that runs the whole product-v2 verification on the current tree and prints a pass/fail table. It exists
// because per-package test runs missed the server's OpenAPI contract suite after Discover endpoints were added: every
// package's tests, the migration checks, the production build and the browser journeys are listed here, in order, and
// a step that is skipped is reported as skipped, never as passed.
//
//   TEST_DB_ADMIN_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/postgres node tooling/verify/v2.mjs [--quick] [--keep-going]
//
// --quick       skip the build and the browser steps (type, lint, contracts and every test suite still run)
// --keep-going  run every step even after one fails (the default stops at the first failure)
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { checkout, databaseName, databaseUrl } from "../dev/test-db.mjs";

const root = resolve(import.meta.dirname, "../..");
const args = new Set(process.argv.slice(2));
const quick = args.has("--quick");
const keepGoing = args.has("--keep-going");
// Not under test-results/: Playwright empties that folder when it starts, which would delete these logs mid-run.
const logs = resolve(root, "node_modules/.cache/verify-v2");
rmSync(logs, { recursive: true, force: true });
mkdirSync(logs, { recursive: true });

const hash = (path) => (existsSync(path) ? createHash("sha256").update(readFileSync(path)).digest("hex") : "missing");
const specPath = resolve(root, "docs/spec.json");

function run(name, command, commandArgs, { env = {}, cwd = root } = {}) {
	const started = Date.now();
	const result = spawnSync(command, commandArgs, {
		cwd,
		env: { ...process.env, ...env },
		encoding: "utf8",
		maxBuffer: 256 * 1024 * 1024,
	});
	const log = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
	writeFileSync(
		resolve(logs, `${String(steps.length + 1).padStart(2, "0")}-${name.replaceAll(/[^a-z0-9]+/gi, "-")}.log`),
		log,
	);
	return { status: result.status === 0 ? "pass" : "FAIL", seconds: Math.round((Date.now() - started) / 1000), log };
}

const steps = [];
const record = (name, outcome, detail = "") => {
	steps.push({ name, ...outcome, detail });
	console.log(
		`${outcome.status.padEnd(7)} ${String(outcome.seconds).padStart(4)}s  ${name}${detail ? `  (${detail})` : ""}`,
	);
	return outcome.status !== "FAIL" || keepGoing;
};
const skip = (name, why) => record(name, { status: "skipped", seconds: 0 }, why);

const dbEnv = {
	TEST_DB_ADMIN_URL: process.env.TEST_DB_ADMIN_URL ?? "postgresql://postgres:postgres@localhost:5432/postgres",
};

function main() {
	const plan = [
		["lint (deny warnings)", () => run("lint", "pnpm", ["lint"])],
		["typecheck, all packages", () => run("typecheck", "pnpm", ["typecheck"])],
		["package boundaries", () => run("boundaries", "pnpm", ["exec", "turbo", "boundaries"])],
		["translation catalogs in sync", () => run("lingui", "pnpm", ["lingui:check"])],
		[
			"migrations: schema and SQL agree",
			() => {
				const before = new Set(readdirSync(resolve(root, "migrations")));
				const outcome = run(
					"migration-drift",
					"pnpm",
					["--filter", "@reactive-resume/db", "exec", "drizzle-kit", "generate", "--name", "drift_check"],
					{
						env: { DATABASE_URL: databaseUrl(databaseName("test")) },
					},
				);
				const created = readdirSync(resolve(root, "migrations")).filter((name) => !before.has(name));
				for (const name of created) rmSync(resolve(root, "migrations", name), { recursive: true, force: true });
				return created.length > 0 || !/No schema changes/.test(outcome.log) ? { ...outcome, status: "FAIL" } : outcome;
			},
		],
		[
			"OpenAPI spec is current",
			() => {
				const before = hash(specPath);
				const outcome = run("openapi", "pnpm", ["docs:gen"]);
				return hash(specPath) === before ? outcome : { ...outcome, status: "FAIL" };
			},
		],
		[
			"every package's tests on real PostgreSQL and Redis (includes API and server contract suites)",
			() =>
				run(
					"tests",
					"pnpm",
					[
						"test:db",
						"exec",
						"--",
						"pnpm",
						"exec",
						"turbo",
						"run",
						"test",
						"--concurrency=1",
						"--force",
						"--filter=!mobile",
					],
					{ env: dbEnv },
				),
		],
		[
			"server OpenAPI contract suite, named",
			() => run("contract", "pnpm", ["--filter", "server", "exec", "vp", "test", "run", "src/openapi"]),
		],
		[
			"outbound-action guard (D-037)",
			() =>
				run("guard", "pnpm", [
					"--filter",
					"@reactive-resume/api",
					"exec",
					"vp",
					"test",
					"run",
					"src/outbound-actions.guard.test.ts",
				]),
		],
	];
	for (const [name, step] of plan) if (!record(name, step())) return;

	if (quick) {
		skip("production build", "--quick");
		skip("browser journeys and accessibility (Chromium)", "--quick");
		skip("browser journeys with sample listings on", "--quick");
		return;
	}
	// Two workers is the supported configuration on a shared laptop (measured in docs/product-v2/verification.md); pass
	// E2E_WORKERS=5 on a machine with spare capacity. It is a capacity setting, not a performance claim.
	const browserWorkers = process.env.E2E_WORKERS ?? "2";
	const build = () => run("build", "pnpm", ["build"]);
	if (!record("production build", build())) return;
	if (
		!record(
			"browser journeys and accessibility (Chromium)",
			run("e2e", "pnpm", ["test:e2e:local", `--workers=${browserWorkers}`], { env: dbEnv }),
		)
	)
		return;
	record(
		"browser journeys with sample listings on",
		run(
			"e2e-samples",
			"pnpm",
			[
				"test:e2e:local",
				"tests/e2e/specs/discover.spec.ts",
				"tests/e2e/specs/workspace.spec.ts",
				`--workers=${browserWorkers}`,
			],
			{
				env: { ...dbEnv, FLAG_ENABLE_SAMPLE_LISTINGS: "true" },
			},
		),
	);
}

main();
const failed = steps.filter((step) => step.status === "FAIL");
writeFileSync(resolve(logs, "summary.json"), JSON.stringify({ checkout, quick, steps }, null, 2));
console.log(
	`\n${steps.length} steps, ${failed.length} failed, ${steps.filter((step) => step.status === "skipped").length} skipped. Logs: node_modules/.cache/verify-v2/`,
);
process.exit(failed.length > 0 ? 1 : 0);
