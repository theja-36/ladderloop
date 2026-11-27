import { mkdirSync } from "node:fs";
// Captures screenshots of the local review environment (synthetic demo account only), one per core screen.
// Usage: node tooling/review/shots.mjs <outDir> [baseUrl]
// Uses the installed Google Chrome when Playwright's bundled browser is absent.
import { chromium } from "@playwright/test";
import { demoPassword } from "./local-secrets.mjs";

const out = process.argv[2];
const base = process.argv[3] ?? "http://localhost:3100";
if (!out) throw new Error("usage: shots.mjs <outDir> [baseUrl]");
mkdirSync(out, { recursive: true });

const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
const page = await context.newPage();
const shot = async (name) => {
	await page.waitForTimeout(1200);
	await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
	console.log("saved", name);
};
const skipSetup = async () => {
	const skip = page.getByRole("button", { name: /skip setup for now/i });
	if (await skip.isVisible().catch(() => false)) await skip.click();
};

await page.goto(`${base}/auth/login`);
await page.getByLabel(/email/i).fill("demo@lol-review.test");
await page
	.getByLabel(/password/i)
	.first()
	.fill(demoPassword());
await page.getByRole("button", { name: /sign in/i }).click();
await page.waitForURL(/dashboard/);

// 1. Guided onboarding, mid-way (the demo account has finished it, so open it directly).
await page.goto(`${base}/dashboard/welcome`);
await shot("01-onboarding");
// 2. Personalised Plan / Today.
await page.goto(`${base}/dashboard`);
await skipSetup();
await shot("02-plan-today");
// 3. Discover search with the detail panel.
await page.goto(`${base}/dashboard/discover`);
await skipSetup();
await page
	.getByRole("radio", { name: /search/i })
	.click()
	.catch(() => {});
await shot("03-discover-search");
await page
	.getByRole("list", { name: "Listings" })
	.getByRole("button")
	.first()
	.click()
	.catch(() => {});
await shot("04-listing-detail");
// 5. Filters, saved searches and employer preferences.
await page
	.getByRole("button", { name: "Filters", exact: true })
	.first()
	.click()
	.catch(() => {});
await shot("05-filters-saved-searches");
await page.keyboard.press("Escape");
// 6. What is covered.
await page
	.getByRole("button", { name: /what's covered/i })
	.click()
	.catch(() => {});
await shot("06-coverage");
await page.keyboard.press("Escape");
// 7. Application pipeline.
await page.goto(`${base}/dashboard/applications`);
await shot("07-pipeline");
// 8. Job-specific workspace overview with its documents.
await page
	.locator("a[href*='/dashboard/applications/']")
	.first()
	.click()
	.catch(() => {});
await shot("08-workspace-documents");
// 9. Monitoring and notification preferences.
await page.goto(`${base}/dashboard/settings/alerts`);
await shot("09-alerts-settings");
await page.goto(`${base}/dashboard/documents`);
await shot("13-documents");
await page.goto(`${base}/dashboard/settings/ai`);
await shot("15-ai-settings");
// 10. Mobile navigation.
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${base}/dashboard`);
await shot("10-mobile-plan");
await page.goto(`${base}/dashboard/discover`);
await shot("11-mobile-discover");
await page.goto(`${base}/dashboard/applications`);
await shot("12-mobile-pipeline");
await page.goto(`${base}/dashboard/documents`);
await shot("14-mobile-documents");
await page.goto(`${base}/dashboard/applications`);
await page
	.locator("a[href*='/dashboard/applications/']")
	.first()
	.click()
	.catch(() => {});
await shot("16-mobile-workspace");
await browser.close();
