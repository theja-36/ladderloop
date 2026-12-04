import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../fixtures/test";

// Automated accessibility checks (axe-core, WCAG 2.0/2.1 A and AA rules) and a keyboard-only run of the critical
// intake journey. axe finds a subset of problems (roughly what a rule can decide from the DOM); it does not replace a
// screen-reader pass, which this environment cannot do (docs/accessibility.md). Serious and critical violations fail the
// test; lesser ones are attached to the report.

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function scan(
	page: Page,
	name: string,
	testInfo: { attach: (n: string, o: { body: string; contentType: string }) => Promise<void> },
) {
	// Colour transitions on a freshly drawn page would be measured half-way: let every animation finish first.
	await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
	await page.waitForTimeout(400);
	const builder = new AxeBuilder({ page }).withTags(TAGS);
	// Known, library-originated, WebKit-only: Base UI's dialog focus guards are rendered as unnamed role="button" spans
	// in Safari so that VoiceOver can move past them. axe reports them (aria-command-name); Chromium does not render
	// them that way. Excluded here only for WebKit and recorded in docs/accessibility.md; our own markup is still scanned.
	if (page.context().browser()?.browserType().name() === "webkit") builder.exclude("[data-base-ui-focus-guard]");
	const results = await builder.analyze();
	const summary = results.violations.map((v) => ({
		id: v.id,
		impact: v.impact,
		help: v.help,
		nodes: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
	}));
	await testInfo.attach(`axe-${name}.json`, {
		body: JSON.stringify(summary, null, 2),
		contentType: "application/json",
	});
	console.log(
		`axe ${name}: ${summary.map((v) => `${v.id}(${v.impact}) at ${v.nodes.join(" | ")}`).join("; ") || "no violations"}`,
	);
	const blocking = summary.filter((v) => v.impact === "serious" || v.impact === "critical");
	expect(blocking, `${name}: serious or critical accessibility violations`).toEqual([]);
}

test("the front page is lol's own, makes no upstream claims, and has no accessibility violations", async ({
	page,
}, testInfo) => {
	const response = await page.goto("/");
	expect(response?.status()).toBe(200);
	await expect(page).toHaveURL((url) => url.pathname === "/");
	await expect(page.getByRole("heading", { level: 1 })).toContainText("Your job search, in one place you control");
	await expect(page.getByRole("heading", { name: "What LadderLoop doesn't do" })).toBeVisible();
	const text = (await page.locator("body").innerText()).toLowerCase();
	for (const upstream of ["reactive resume", "rxresu.me", "amruth", "open source", "free"])
		expect(text).not.toContain(upstream);
	await scan(page, "front-page", testInfo);
	// The inherited pages stay off.
	await page.goto("/ats-checker");
	await expect(page).not.toHaveURL(/ats-checker/);
});

test("the sign-in page has no serious accessibility violations", async ({ page }, testInfo) => {
	await page.goto("/auth/login");
	await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
	await scan(page, "sign-in", testInfo);
});

test("the intake screens have no serious accessibility violations", async ({ authPage: page }, testInfo) => {
	const created = await page.request.post("/api/openapi/applications", {
		data: {
			company: "Example Labs",
			role: "Data Analyst Intern",
			opportunityKind: "internship",
			targetCountry: "DE",
			deadline: "2027-03-01",
			salaryDetail: { min: 1200, max: null, currency: "EUR", period: "month" },
			jobDescription: "A synthetic posting.",
		},
	});
	await expect(created).toBeOK();
	const id: string = await created.json();

	await page.goto("/dashboard/applications");
	await expect(page.getByText("Data Analyst Intern").first()).toBeVisible();
	await scan(page, "applications-list", testInfo);

	await page.goto("/dashboard/applications?create=true");
	await expect(page.getByRole("heading", { name: "Save a job" })).toBeVisible();
	await page.getByLabel("Country of the role").selectOption("DE");
	await scan(page, "save-a-job-dialog", testInfo);

	await page.goto(`/dashboard/applications/${id}?details=true`);
	await expect(page.getByTestId("fact-kind")).toBeVisible();
	await scan(page, "application-detail", testInfo);

	await page.goto("/dashboard/career/knowledge/preferences");
	await expect(page.getByText("Countries you want to work in")).toBeVisible();
	await scan(page, "career-preferences", testInfo);
});

test("the intake journey works from the keyboard alone", async ({ authPage: page }) => {
	await page.goto("/dashboard/applications?create=true");
	await expect(page.getByRole("heading", { name: "Save a job" })).toBeVisible();
	// The dialog opens on its first field.
	await expect(page.getByRole("textbox", { name: "Job link or posting text" })).toBeFocused();
	await page.keyboard.type("Marketing Intern at Example Labs. Apply by 1 March 2027.");

	const tabTo = async (name: string | RegExp, role: "textbox" | "combobox" | "radio" | "button" = "textbox") => {
		const target = page.getByRole(role, { name });
		for (let i = 0; i < 40; i++) {
			if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
			await page.keyboard.press("Tab");
		}
		throw new Error(`Could not reach ${String(name)} with Tab`);
	};

	// The pasted text's first line may have filled these as a guess; typing over a field replaces its content.
	await tabTo("Company", "textbox");
	await page.keyboard.press("ControlOrMeta+A");
	await page.keyboard.type("Example Labs");
	await tabTo("Role", "textbox");
	await page.keyboard.press("ControlOrMeta+A");
	await page.keyboard.type("Marketing Intern");

	// A radio group: arrow keys move the choice.
	await tabTo("Job", "radio");
	await page.keyboard.press("ArrowRight");
	await expect(page.getByRole("radio", { name: "Internship" })).toBeChecked();

	await tabTo("Country of the role", "combobox");
	await page.keyboard.type("Germany");
	await expect(page.getByLabel("Country of the role")).toHaveValue("DE");

	await tabTo("Save job", "button");
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\/dashboard\/applications\/[^/?]+/);

	const list = await (await page.request.get("/api/openapi/applications")).json();
	expect(list).toHaveLength(1);
	expect(list[0]).toMatchObject({
		company: "Example Labs",
		role: "Marketing Intern",
		opportunityKind: "internship",
		targetCountry: "DE",
	});
});

test("the Save a job dialog fits a phone-width screen without sideways scrolling", async ({ authPage: page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto("/dashboard/applications?create=true");
	await expect(page.getByRole("heading", { name: "Save a job" })).toBeVisible();
	await page.getByRole("textbox", { name: "Job link or posting text" }).fill("Data Analyst at Example Labs. Berlin.");
	await expect(page.getByTestId("opportunity-fields")).toBeVisible();
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	expect(overflow).toBeLessThanOrEqual(0);
	await expect(page.getByRole("button", { name: "Save job" })).toBeVisible();
});
