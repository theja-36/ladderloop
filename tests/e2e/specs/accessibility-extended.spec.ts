import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../fixtures/test";

// The major resume, application, career and settings screens: axe-core (WCAG 2.0/2.1 A and AA), a keyboard walk that
// must not get stuck, the skip link, and a phone-width check for sideways scrolling. Automated checks find only part
// of what a person with a screen reader or switch device would; that pass is still pending (docs/accessibility.md).

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

// Many screens are walked in one test; the default 30 seconds is not enough.
test.describe.configure({ timeout: 300_000 });

async function settle(page: Page) {
	await page.waitForLoadState("load");
	// The editors hold a live connection open, so "network idle" never comes; wait for the app to draw instead.
	await page.waitForTimeout(1200);
	// A page with a looping animation never goes quiet: wait a few seconds at most, then measure anyway.
	await page
		.waitForFunction(
			() => document.getAnimations().every((animation) => animation.playState !== "running"),
			undefined,
			{ timeout: 4000 },
		)
		.catch(() => {});
	await page.waitForTimeout(300);
}

async function scan(page: Page, name: string, attach: (name: string, body: string) => Promise<void>) {
	await settle(page);
	const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
	const summary = results.violations.map((v) => ({
		id: v.id,
		impact: v.impact,
		nodes: v.nodes.slice(0, 4).map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`),
	}));
	console.log(
		`axe ${name}: ${summary.map((v) => `${v.id}(${v.impact}) at ${v.nodes.join(" | ")}`).join("; ") || "no violations"}`,
	);
	await attach(`axe-${name}.json`, JSON.stringify(summary, null, 2));
	return summary.filter((v) => v.impact === "serious" || v.impact === "critical");
}

/** Tab through the page: focus must move through many distinct elements and never stay on one (a keyboard trap). */
async function walk(page: Page, steps = 45) {
	// Walk only once the page has drawn something to walk through; a fixed delay was too short on a busy machine and
	// measured an unhydrated page ("focus stays on the body") instead of the screen.
	await page
		.waitForFunction(
			() =>
				document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])').length >=
				5,
			undefined,
			{ timeout: 20_000 },
		)
		.catch(() => {});
	const seen = new Set<string>();
	let stuck = 0;
	let last = "";
	for (let i = 0; i < steps; i++) {
		await page.keyboard.press("Tab");
		const id = await page.evaluate(() => {
			const el = document.activeElement as HTMLElement | null;
			if (!el || el === document.body) return "body";
			return `${el.tagName}:${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? ""}:${el.id}`;
		});
		stuck = id === last ? stuck + 1 : 0;
		last = id;
		seen.add(id);
		if (stuck >= 4) return { trapped: id, distinct: seen.size };
	}
	return { trapped: null, distinct: seen.size };
}

test("resume, application, career and settings screens have no serious accessibility violations and no keyboard traps", async ({
	authPage: page,
}, testInfo) => {
	const attach = (name: string, body: string) => testInfo.attach(name, { body, contentType: "application/json" });
	const resume = await (
		await page.request.post("/api/openapi/resumes", { data: { name: "A11y resume", tags: [], withSampleData: true } })
	).json();
	const application = await (
		await page.request.post("/api/openapi/applications", {
			data: { company: "Example Labs", role: "Data Analyst", jobDescription: "Synthetic." },
		})
	).json();
	await page.request.post("/api/openapi/career/offers", {
		data: {
			applicationId: application,
			version: "written",
			currency: "EUR",
			period: "year",
			base: 65000,
			variable: null,
			variableConditions: "",
			equity: "",
			location: "",
			officeDays: null,
			leave: "",
			learning: null,
			respondBy: null,
		},
	});
	const letter = await (
		await page.request.post("/api/openapi/cover-letters", {
			data: { name: "A11y letter", content: "<p>Dear team,</p>" },
		})
	).json();

	const screens: [string, string][] = [
		["today", "/dashboard"],
		["discover", "/dashboard/discover"],
		["linkedin", "/dashboard/career/linkedin"],
		["linkedin-check", "/dashboard/career/linkedin-check"],
		["welcome", "/dashboard/welcome"],
		["documents", "/dashboard/documents"],
		["resumes", "/dashboard/resumes"],
		["resume-editor", `/builder/${resume}`],
		["letter-editor", `/builder/letter/${letter.id}`],
		["applications-board", "/dashboard/applications?view=board"],
		["applications-list", "/dashboard/applications"],
		["application-overview", `/dashboard/applications/${application}`],
		["application-fit", `/dashboard/applications/${application}/fit`],
		["application-apply", `/dashboard/applications/${application}/apply`],
		["application-prepare", `/dashboard/applications/${application}/prepare`],
		["application-debrief", `/dashboard/applications/${application}/debrief`],
		["career", "/dashboard/career"],
		["offers", "/dashboard/career/offers"],
		["settings-account", "/dashboard/settings/account"],
		["settings-preferences", "/dashboard/settings/preferences"],
		["settings-alerts", "/dashboard/settings/alerts"],
		["settings-ai", "/dashboard/settings/ai"],
		["settings-plan", "/dashboard/settings/plan"],
		["trash", "/dashboard/trash"],
		["employers", "/dashboard/discover/employers"],
		["readiness", "/dashboard/applications/readiness"],
		["email-updates", "/dashboard/applications/updates"],
		["portfolio", "/dashboard/career/portfolio"],
		["project-evidence", "/dashboard/career/evidence"],
		["outreach", "/dashboard/career/outreach"],
		["settings-profile", "/dashboard/settings/profile"],
		["settings-job-search", "/dashboard/settings/job-search"],
	];
	const blocking: Record<string, unknown> = {};
	const traps: Record<string, unknown> = {};
	for (const [name, path] of screens) {
		await page.goto(path);
		const serious = await scan(page, name, attach);
		if (serious.length) blocking[name] = serious;
		const walked = await walk(page);
		if (walked.trapped || walked.distinct < 5) traps[name] = walked;
	}
	expect(blocking, "serious or critical violations").toEqual({});
	// Playwright's WebKit follows Safari's default of not tabbing to links, so "too few stops" there measures the
	// browser setting, not the page. The walk is asserted on Chromium; on WebKit it is recorded, not judged.
	if (page.context().browser()?.browserType().name() === "webkit") {
		await attach("keyboard-walk-webkit-not-judged.json", JSON.stringify(traps, null, 2));
	} else {
		expect(traps, "keyboard traps or screens with too few focusable stops").toEqual({});
	}
});

test("the skip link is the first focusable element and moves focus to the page's main content", async ({
	authPage: page,
}) => {
	await page.goto("/dashboard/applications");
	await settle(page);
	// The app moves focus to the page heading on arrival (so a screen-reader user starts in the content); the skip link
	// must still come first in the page, and work when reached.
	const first = await page.evaluate(() => {
		const el = document.querySelector<HTMLElement>(
			"a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])",
		);
		return el?.textContent?.trim() ?? "";
	});
	expect(first).toBe("Skip to main content");
	const skip = page.getByRole("link", { name: "Skip to main content" });
	await skip.focus();
	await expect(skip).toBeFocused();
	await page.keyboard.press("Enter");
	await expect.poll(() => page.evaluate(() => document.activeElement?.id ?? "")).toBe("main-content");
});

test("the major screens fit a phone-width screen without sideways scrolling", async ({ authPage: page }) => {
	test.setTimeout(240_000);
	await page.setViewportSize({ width: 375, height: 812 });
	const resume = await (
		await page.request.post("/api/openapi/resumes", { data: { name: "Phone resume", tags: [], withSampleData: true } })
	).json();
	const application = await (
		await page.request.post("/api/openapi/applications", { data: { company: "Example Labs", role: "Data Analyst" } })
	).json();
	const overflowing: Record<string, number> = {};
	for (const path of [
		"/dashboard",
		"/dashboard/documents",
		"/dashboard/discover",
		"/dashboard/welcome",
		"/dashboard/applications",
		`/dashboard/applications/${application}`,
		`/dashboard/applications/${application}/fit`,
		`/dashboard/applications/${application}/debrief`,
		"/dashboard/settings/alerts",
		"/dashboard/career",
		"/dashboard/career/offers",
		"/dashboard/settings",
		"/dashboard/settings/account",
		"/dashboard/settings/plan",
		"/dashboard/discover/employers",
		"/dashboard/applications/readiness",
		"/dashboard/applications/updates",
		"/dashboard/career/portfolio",
		"/dashboard/career/evidence",
		"/dashboard/career/outreach",
		`/builder/${resume}`,
		"/",
	]) {
		await page.goto(path);
		await settle(page);
		const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
		if (overflow > 0) overflowing[path] = overflow;
	}
	expect(overflowing, "pages wider than the phone screen").toEqual({});
});
