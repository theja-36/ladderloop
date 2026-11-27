import { mkdirSync, writeFileSync } from "node:fs";
// Screenshots of every core screen at desktop, tablet and phone widths, from the LOCAL review environment with its
// synthetic demo account, plus simple load measurements. Usage:
//   node tooling/review/shots-v3.mjs <outDir> [--only=name,name] [--widths=desktop,tablet,phone] [--metrics] [--dark]
import { chromium } from "@playwright/test";
import { demoPassword } from "./local-secrets.mjs";

const [out, ...flags] = process.argv.slice(2);
if (!out) throw new Error("usage: shots-v3.mjs <outDir> [--only=] [--widths=] [--metrics] [--dark]");
const option = (name) =>
	flags
		.find((f) => f.startsWith(`--${name}=`))
		?.split("=")[1]
		?.split(",");
const base = process.env.LOL_REVIEW_URL ?? "http://localhost:3100";
mkdirSync(out, { recursive: true });

const WIDTHS = { desktop: [1440, 900], tablet: [834, 1112], phone: [390, 844] };
const browser = await chromium.launch();
const context = await browser.newContext({
	viewport: { width: 1440, height: 900 },
	reducedMotion: "reduce",
	colorScheme: flags.includes("--dark") ? "dark" : "light",
});
const page = await context.newPage();
await page.goto(`${base}/auth/login`);
await page.getByLabel(/email/i).fill("demo@lol-review.test");
await page
	.getByLabel(/password/i)
	.first()
	.fill(demoPassword());
await page.getByRole("button", { name: /sign in/i }).click();
await page.waitForURL(/dashboard/);

// A capture of the loading spinner once passed as "saved": every screen now has to show some text first, and
// server errors are printed so a rate limit or a crash is not mistaken for a slow page.
page.on("response", (response) => {
	if (response.status() >= 429) console.log("HTTP", response.status(), new URL(response.url()).pathname);
});

const api = async (path) => (await page.request.get(`${base}/api/openapi${path}`)).json();
const applications = await api("/applications");
const resumes = await api("/resumes");
const letters = await api("/cover-letters").catch(() => []);
const application = applications.find((a) => a.status === "interview") ?? applications[0];
const letterList = Array.isArray(letters) ? letters : (letters.items ?? []);

const click = (role, name) => () => page.getByRole(role, { name }).first().click({ timeout: 4000 });
const SCREENS = [
	["onboarding", "/dashboard/welcome"],
	["today", "/dashboard"],
	["discover", "/dashboard/discover"],
	[
		"listing-detail",
		"/dashboard/discover",
		async () => {
			await click("radio", /search/i)();
			await page.getByRole("list", { name: "Listings" }).getByRole("button").first().click({ timeout: 4000 });
		},
	],
	["coverage", "/dashboard/discover", click("button", /what's covered/i)],
	["employers", "/dashboard/discover/employers"],
	[
		"employer",
		"/dashboard/discover/employers",
		async () => {
			await page.getByRole("list", { name: "Employers" }).getByRole("link").first().click({ timeout: 4000 });
		},
	],
	["documents", "/dashboard/documents"],
	["resume-workspace", resumes[0] && `/builder/${resumes[0].id}`],
	["letter-workspace", letterList[0] && `/builder/letter/${letterList[0].id}`],
	["pipeline", "/dashboard/applications"],
	["application", application && `/dashboard/applications/${application.id}`],
	["interview", application && `/dashboard/applications/${application.id}/interview`],
	["status-review", "/dashboard/applications/updates"],
	["readiness", "/dashboard/applications/readiness"],
	["outreach", "/dashboard/career/outreach"],
	["portfolio", "/dashboard/career/portfolio"],
	["evidence", "/dashboard/career/evidence"],
	["career", "/dashboard/career"],
	["offers", "/dashboard/career/offers"],
	["settings-ai", "/dashboard/settings/ai"],
	["settings-account", "/dashboard/settings/account"],
	["settings-plan", "/dashboard/settings/plan"],
	["settings-profile", "/dashboard/settings/profile"],
	["settings-job-search", "/dashboard/settings/job-search"],
	["settings-alerts", "/dashboard/settings/alerts"],
	["settings-preferences", "/dashboard/settings/preferences"],
	["queue", "/dashboard/applications/queue"],
	["teams", "/dashboard/career/teams"],
	[
		"team",
		"/dashboard/career/teams",
		async () => {
			await page.locator('[data-design="mw"] ul a').first().click({ timeout: 4000 });
		},
	],
	["linkedin", "/dashboard/career/linkedin"],
	["settings-developer", "/dashboard/settings/developer"],
];

const metrics = [];
const only = option("only");
for (const width of option("widths") ?? Object.keys(WIDTHS)) {
	const [w, h] = WIDTHS[width];
	await page.setViewportSize({ width: w, height: h });
	for (const [name, path, act] of SCREENS) {
		if (!path || (only && !only.includes(name))) continue;
		try {
			await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 30_000 });
			// Editors keep a connection open, so "idle" is waited for but not required.
			await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
			const skip = page.getByRole("button", { name: /skip setup for now/i });
			if (name !== "onboarding" && (await skip.isVisible().catch(() => false))) await skip.click();
			if (act) await act();
			// The loading spinner has no text.
			await page.waitForFunction(() => document.body.innerText.trim().length > 60, undefined, { timeout: 20_000 });
			await page.waitForTimeout(900);
			if (await page.getByText(/page not found|this page doesn't exist/i).count()) continue;
			await page.screenshot({ path: `${out}/${width}-${name}.png` });
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
			);
			if (overflow > 0) console.log("OVERFLOW", width, name, overflow);
			console.log("saved", width, name);
			// Sign-in checks are limited to 60 a minute per person; going faster leaves the app on its spinner.
			await page.waitForTimeout(2500);
		} catch (error) {
			console.log("FAILED", width, name, String(error).split("\n")[0]);
		}
	}
}

if (flags.includes("--metrics")) {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.addInitScript(() => {
		window.__m = { cls: 0, lcp: 0 };
		new PerformanceObserver((list) => {
			for (const e of list.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value;
		}).observe({ type: "layout-shift", buffered: true });
		new PerformanceObserver((list) => {
			for (const e of list.getEntries()) window.__m.lcp = e.startTime;
		}).observe({ type: "largest-contentful-paint", buffered: true });
	});
	const cdp = await context.newCDPSession(page);
	await cdp.send("Network.enable");
	await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
	for (const path of ["/dashboard", "/dashboard/discover", "/dashboard/applications", "/dashboard/documents"]) {
		await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
		await page.waitForTimeout(1500);
		metrics.push(
			await page.evaluate((path) => {
				const resources = performance.getEntriesByType("resource");
				const bytes = (test) =>
					resources.filter((r) => test.test(r.name)).reduce((sum, r) => sum + r.encodedBodySize, 0);
				return {
					path,
					lcpMs: Math.round(window.__m.lcp),
					cls: Number(window.__m.cls.toFixed(4)),
					fontBytes: bytes(/\.woff2?(\?|$)/),
					fontFiles: resources.filter((r) => /\.woff2?(\?|$)/.test(r.name)).map((r) => r.name.split("/").pop()),
					cssBytes: bytes(/\.css(\?|$)/),
					jsBytes: bytes(/\.js(\?|$)/),
				};
			}, path),
		);
	}
	writeFileSync(`${out}/metrics.json`, JSON.stringify(metrics, null, 2));
	console.log(JSON.stringify(metrics));
}
await browser.close();
