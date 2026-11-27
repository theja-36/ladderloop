import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { Pool } from "pg";

// A bounded, LOCAL load and concurrency check of the built server (`pnpm build` first), with production rate limiting
// on and a throwaway database and Redis. It checks correctness under concurrency (no 5xx, exactly-once guards, the
// per-account ceiling), and reports latencies for this machine. It is not a capacity test of any real deployment.
//
// Usage: node tooling/ops/load-check.mjs   (env: LOAD_ADMIN_URL, LOAD_REDIS_URL)

const root = resolve(import.meta.dirname, "../..");
const adminUrl = new URL(process.env.LOAD_ADMIN_URL ?? "postgresql://postgres:postgres@127.0.0.1:55901/postgres");
const redisUrl = process.env.LOAD_REDIS_URL ?? "redis://127.0.0.1:56901";
if (!["localhost", "127.0.0.1", "[::1]"].includes(adminUrl.hostname)) throw new Error("Local database only.");

const port = await new Promise((ok) => {
	const s = createServer();
	s.listen(0, () => {
		const p = s.address().port;
		s.close(() => ok(p));
	});
});
const DB = "lol_load_check";
const admin = new Pool({ connectionString: adminUrl.href, max: 1 });
await admin.query(`DROP DATABASE IF EXISTS ${DB}`);
await admin.query(`CREATE DATABASE ${DB}`);
await admin.end();
const dbUrl = new URL(adminUrl);
dbUrl.pathname = `/${DB}`;
const base = `http://127.0.0.1:${port}`;
const storage = resolve(tmpdir(), "lol-load-check");
mkdirSync(storage, { recursive: true });

const server = spawn("node", ["apps/server/dist/index.mjs"], {
	cwd: root,
	env: {
		...process.env,
		NODE_ENV: "production",
		PORT: String(port),
		APP_URL: base,
		DATABASE_URL: dbUrl.href,
		REDIS_URL: redisUrl,
		AUTH_SECRET: "isolated-load-auth-secret-32-characters",
		ENCRYPTION_SECRET: "isolated-load-encryption-secret-32chars",
		STORAGE_BACKEND: "local",
		LOCAL_STORAGE_PATH: storage,
		FLAG_DISABLE_API_RATE_LIMIT: "false",
	},
	stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));
const stop = () => server.kill("SIGTERM");
process.on("exit", stop);

for (let i = 0; i < 120; i++) {
	try {
		if ((await fetch(`${base}/api/health`)).ok) break;
	} catch {}
	await new Promise((r) => setTimeout(r, 500));
	if (i === 119) {
		console.error(serverLog.slice(-2000));
		throw new Error("Server did not become healthy.");
	}
}
console.log(`Server up on ${base} (production mode, rate limiting on).`);

const rss = () =>
	Number(
		execFileSync("ps", ["-o", "rss=", "-p", String(server.pid)])
			.toString()
			.trim(),
	) / 1024;
const startRss = rss();
const pct = (values, p) =>
	values.toSorted((a, b) => a - b)[Math.min(values.length - 1, Math.floor((values.length * p) / 100))];
async function burst(label, total, concurrency, make) {
	const latencies = [];
	const statuses = {};
	let next = 0;
	const started = performance.now();
	await Promise.all(
		Array.from({ length: concurrency }, async () => {
			while (next < total) {
				const i = next++;
				const t = performance.now();
				let status;
				try {
					status = (await make(i)).status;
				} catch {
					status = "network-error";
				}
				latencies.push(performance.now() - t);
				statuses[status] = (statuses[status] ?? 0) + 1;
			}
		}),
	);
	const seconds = (performance.now() - started) / 1000;
	console.log(
		`${label}: ${total} requests, concurrency ${concurrency}, ${(total / seconds).toFixed(0)} req/s, p50 ${pct(latencies, 50).toFixed(0)} ms, p95 ${pct(latencies, 95).toFixed(0)} ms, max ${Math.max(...latencies).toFixed(0)} ms, statuses ${JSON.stringify(statuses)}`,
	);
	return statuses;
}

let failures = 0;
const expect = (ok, message) => {
	console.log(`  ${ok ? "✓" : "✗"} ${message}`);
	if (!ok) failures++;
};

// 1. Unauthenticated liveness and readiness.
const live = await burst("GET /api/health/live", 1000, 50, () => fetch(`${base}/api/health/live`));
expect(live[200] === 1000, "liveness answered 200 every time");
const ready = await burst("GET /api/health (readiness)", 300, 20, () => fetch(`${base}/api/health`));
expect(ready[200] === 300, "readiness answered 200 every time with the database and Redis up");

// 2. Accounts (synthetic).
let accountCount = 0;
const signUpRequest = (n) =>
	fetch(`${base}/api/auth/sign-up/email`, {
		method: "POST",
		headers: { "content-type": "application/json", origin: base, referer: `${base}/auth/register` },
		body: JSON.stringify({
			name: "Load Test",
			email: `load-${n}@example.test`,
			password: "Password123!",
			username: `load_${n}`,
			displayUsername: `load_${n}`,
			callbackURL: "/dashboard",
		}),
	});
async function newAccount() {
	const n = `${Date.now()}_${accountCount++}`;
	let response;
	// Sign-up has its own per-address limit; honour its Retry-After instead of working around it.
	for (let attempt = 0; attempt < 8; attempt++) {
		response = await signUpRequest(n);
		if (response.status !== 429) break;
		const wait = Number(response.headers.get("x-retry-after") ?? response.headers.get("retry-after") ?? 10);
		console.log(`  sign-up limited; waiting ${wait}s`);
		await new Promise((r) => setTimeout(r, (Number.isFinite(wait) ? wait : 10) * 1000 + 500));
	}
	expect(response.ok, `synthetic account created (${response.status})`);
	const cookie = response.headers
		.getSetCookie()
		.map((c) => c.split(";")[0])
		.join("; ");
	const call = (path, init = {}) =>
		fetch(`${base}/api/openapi${path}`, {
			...init,
			headers: { cookie, origin: base, "content-type": "application/json", ...init.headers },
		});
	call.cookie = cookie;
	return call;
}
const api = await newAccount();

// 3. Seed and read a realistic list.
const seeded = await burst("POST /applications (seed)", 300, 10, (i) =>
	api("/applications", {
		method: "POST",
		body: JSON.stringify({
			company: `Example Co ${i}`,
			role: `Role ${i}`,
			jobDescription: "Synthetic posting. ".repeat(50),
		}),
	}),
);
expect(seeded[200] === 300, "300 saves succeeded");
const list = await burst("GET /applications/summary", 400, 20, () => api("/applications/summary"));
expect(list[200] === 400, "list answered 200 every time");

// 4. Exactly-once under concurrency: the same posting link saved 40 times at once.
const link = "https://jobs.example.test/load/one-posting";
const dupApi = await newAccount();
const dup = await burst("POST /applications (same link ×40)", 40, 40, () =>
	dupApi("/applications", {
		method: "POST",
		body: JSON.stringify({ company: "Dup Co", role: "Dup Role", sourceUrl: link }),
	}),
);
expect(dup[200] === 1, `exactly one of 40 concurrent saves of one link succeeded (${dup[200] ?? 0})`);
expect(
	!dup["network-error"] && !Object.keys(dup).some((s) => String(s).startsWith("5")),
	"the rest were refused cleanly, with no 5xx",
);

// 5. The per-account ceiling (1,200 per minute) answers 429, and a different account is not affected by it.
const flood = await burst("GET /billing/status ×1500 (ceiling test)", 1500, 50, () => api("/billing/status"));
expect(flood[429] > 0, `the per-account ceiling returned 429 after the budget (${flood[429] ?? 0} refusals)`);
expect(!Object.keys(flood).some((s) => String(s).startsWith("5")), "no 5xx while limited");
const otherApi = await newAccount();
const otherStatus = (await otherApi("/billing/status")).status;
expect(otherStatus === 200, `another account is not limited by the first one's flood (${otherStatus})`);

// 5b. What the per-account ceiling must NOT touch: probes, the webhook route and the auth endpoints are outside the API
// procedures that carry it, so a flooded account cannot take them down. (Their own limits, if any, are separate.)
{
	const probe = async (label, make, okStatuses) => {
		const response = await make();
		expect(
			okStatuses.includes(response.status),
			`${label} still answers while an account is limited (${response.status})`,
		);
	};
	const flooded = await newAccount();
	await burst("flood a second account to its ceiling", 1300, 50, () => flooded("/billing/status"));
	await probe("GET /api/health/live", () => fetch(`${base}/api/health/live`), [200]);
	await probe("GET /api/health (readiness)", () => fetch(`${base}/api/health`), [200]);
	await probe(
		"POST /api/billing/webhook/fixture (no provider configured)",
		() => fetch(`${base}/api/billing/webhook/fixture`, { method: "POST", body: "{}" }),
		[404],
	);
	await probe("GET /api/auth/get-session (no cookie)", () => fetch(`${base}/api/auth/get-session`), [200]);
	const reset = await fetch(`${base}/api/auth/request-password-reset`, {
		method: "POST",
		headers: { "content-type": "application/json", origin: base },
		body: JSON.stringify({ email: "nobody@example.test", redirectTo: "/auth/reset-password" }),
	});
	expect(reset.status !== 429, `password-recovery request is not refused by the account ceiling (${reset.status})`);
	const limited = await flooded("/billing/status");
	expect(limited.status === 429, `and the flooded account itself is still limited (${limited.status})`);
}

// 5c. A hostile PDF. Its parse must not stop the server answering, must end near the deadline, must free its slot, and
// must leave no process spinning afterwards.
{
	const pdfApi = await newAccount();
	const pages = (n, content) => {
		const objs = [];
		objs.push("<< /Type /Catalog /Pages 2 0 R >>");
		objs.push(
			`<< /Type /Pages /Kids [${Array.from({ length: n }, (_, i) => `${3 + i * 2} 0 R`).join(" ")}] /Count ${n} >>`,
		);
		for (let i = 0; i < n; i++) {
			objs.push(
				`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${4 + i * 2} 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>`,
			);
			objs.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
		}
		let out = "%PDF-1.7\n";
		objs.forEach((o, i) => (out += `${i + 1} 0 obj\n${o}\nendobj\n`));
		return out + `trailer\n<< /Root 1 0 R /Size ${objs.length + 1} >>\n%%EOF`;
	};
	const upload = (text) => {
		const form = new FormData();
		form.set("file", new File([text], "cv.pdf", { type: "application/pdf" }));
		return fetch(`${base}/api/openapi/pdf-checks`, {
			method: "POST",
			body: form,
			headers: { cookie: pdfApi.cookie, origin: base },
		});
	};
	const anonymous = await (() => {
		const form = new FormData();
		form.set("file", new File([pages(1, "BT ET")], "cv.pdf"));
		return fetch(`${base}/api/openapi/pdf-checks`, { method: "POST", body: form });
	})();
	expect(anonymous.status === 401, `PDF reading is refused to an anonymous caller (${anonymous.status})`);
	const normal = await upload(pages(1, "BT /F1 12 Tf (Dana Example, analyst) Tj ET"));
	expect(normal.status === 200, `a normal PDF is read (${normal.status})`);
	let worst = 0;
	let polling = true;
	const poll = (async () => {
		while (polling) {
			const t = performance.now();
			await fetch(`${base}/api/health/live`).catch(() => {});
			worst = Math.max(worst, performance.now() - t);
			await new Promise((r) => setTimeout(r, 100));
		}
	})();
	const started = performance.now();
	const hostile = await upload(pages(1, "q\n".repeat(60_000) + "Q\n".repeat(60_000)));
	const took = (performance.now() - started) / 1000;
	polling = false;
	await poll;
	console.log(
		`hostile PDF (~${Math.round((120_000 * 2) / 1024)} KB of nested graphics state): answered ${hostile.status} after ${took.toFixed(1)} s; slowest liveness answer meanwhile ${worst.toFixed(0)} ms`,
	);
	expect(hostile.status === 400, `the hostile PDF was refused (${hostile.status})`);
	expect(took < 45, `and it was stopped near the deadline (${took.toFixed(1)} s)`);
	expect(worst < 1000, `while the server kept answering other requests (slowest ${worst.toFixed(0)} ms)`);
	const cpu = () => {
		const t = execFileSync("ps", ["-o", "time=", "-p", String(server.pid)])
			.toString()
			.trim();
		const [m, sec] = t.split(":");
		return Number(m) * 60 + Number(sec);
	};
	const before = cpu();
	await new Promise((r) => setTimeout(r, 3000));
	expect(cpu() - before < 1.5, `no work keeps running afterwards (${(cpu() - before).toFixed(2)} s of CPU in 3 s)`);
	const after = await upload(pages(1, "BT /F1 12 Tf (Dana Example again) Tj ET"));
	expect(after.status === 200 || after.status === 429, `and a normal PDF is still read afterwards (${after.status})`);
}

// 6. Memory.
const endRss = rss();
console.log(`Server memory: ${startRss.toFixed(0)} MB at start, ${endRss.toFixed(0)} MB after (RSS, this machine).`);
expect(endRss < startRss + 600, "memory stayed within 600 MB of its starting size");
expect(!/unhandledRejection|FATAL|Out of memory/i.test(serverLog), "no unhandled rejection or crash in the server log");

stop();
const cleanup = new Pool({ connectionString: adminUrl.href, max: 1 });
await new Promise((r) => setTimeout(r, 1500));
await cleanup.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
await cleanup.end();
if (failures) console.log("--- server log (tail) ---\n" + serverLog.slice(-3500));
console.log(failures ? `LOAD CHECK FAILED (${failures})` : "LOAD CHECK PASSED (local, bounded)");
process.exit(failures ? 1 : 0);
