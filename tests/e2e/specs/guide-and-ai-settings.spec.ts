import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../fixtures/test";

// The guide, the AI settings and "describe what you want" in the production build, with no AI provider, no local model
// and no job source. These go through the real client and the built message catalogue, which component tests bypass: an
// AI settings read that the consent check blocked, or a sentence still shown as its catalogue code, only appears here.

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function serious(page: Page) {
	// Colours mid-transition measure as failures; wait for the page to stop moving first.
	await page
		.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"), undefined, {
			timeout: 4000,
		})
		.catch(() => {});
	const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
	return results.violations
		.filter((v) => v.impact === "serious" || v.impact === "critical")
		.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

/** A new account is sent to the welcome questions on first visit; skip them, then open the page asked for. */
async function open(page: Page, path: string) {
	await page.goto(path);
	const skip = page.getByRole("button", { name: "Skip setup for now" });
	const welcome = await skip.waitFor({ state: "visible", timeout: 8000 }).then(
		() => true,
		() => false,
	);
	if (!welcome) return;
	await expect(async () => {
		if (await skip.isVisible()) await skip.click({ timeout: 2000 });
		await expect(skip).toHaveCount(0, { timeout: 6000 });
	}).toPass({ timeout: 40_000 });
	await page.goto(path);
}

const sidewaysOverflow = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

function watchCatalogue(page: Page) {
	const warnings: string[] = [];
	page.on("console", (message) => {
		if (/uncompiled message|missing message/i.test(message.text())) warnings.push(message.text());
	});
	return warnings;
}

test.describe.configure({ timeout: 120_000 });

test("Plan and the job page suggest what to check, and a suggestion can be set aside and brought back", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	const profile = await (await page.request.get("/api/openapi/career/profile")).json();
	await expect(
		await page.request.put("/api/openapi/career/profile", { data: { ...profile, sponsorshipNeed: "yes" } }),
	).toBeOK();
	const created = await page.request.post("/api/openapi/applications", {
		data: {
			company: "Example Labs",
			role: "Data Analyst",
			status: "saved",
			deadline: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
			sourceUrl: "https://jobs.example.test/1",
			jobDescription: "Synthetic posting. We are not offering sponsorship for this role.",
		},
	});
	await expect(created).toBeOK();

	// The card carries the due application's most urgent finding, which here is the refusal rather than the date.
	const refusal = "The posting appears to rule out sponsorship";
	await open(page, "/dashboard");
	const next = page.getByRole("region", { name: refusal });
	await expect(next).toContainText("Suggested next step");
	await expect(next).toContainText("Example Labs");
	await expect(next).toContainText("LadderLoop doesn't decide whether you're eligible.");
	expect(await serious(page)).toEqual([]);

	await next.getByRole("link", { name: "Open application" }).click();
	// A finding about the posting opens the job's details, where the saved posting is; the checklist is behind them.
	const details = page.getByRole("dialog", { name: "Details" });
	await expect(details.getByRole("button", { name: "Saved copy" })).toBeVisible();
	await details.getByRole("button", { name: "Close", exact: true }).click();
	await expect(details).toHaveCount(0);
	const checklist = page.getByRole("region", { name: "Before you apply" });
	await expect(checklist.getByText(refusal)).toBeVisible();
	await expect(checklist.getByText("We are not offering sponsorship for this role", { exact: false })).toBeVisible();
	await expect(checklist.getByText("No resume attached")).toBeVisible();
	await expect(checklist.getByText("Answer eligibility questions yourself")).toBeVisible();

	await checklist.getByRole("button", { name: new RegExp(`Set aside: .*${refusal}`) }).click();
	await expect(checklist.getByRole("button", { name: "1 set aside" })).toBeVisible();
	await expect(checklist.getByText("From the posting")).toHaveCount(0);
	await page.reload();
	await checklist.getByRole("button", { name: "1 set aside" }).click();
	await checklist.getByRole("button", { name: "Bring back" }).click();
	await expect(checklist.getByText("From the posting")).toBeVisible();
	expect(await serious(page)).toEqual([]);

	await page.setViewportSize({ width: 390, height: 844 });
	await expect(checklist).toBeVisible();
	expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
	await page.goto("/dashboard");
	await expect(next).toBeVisible();
	expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
	expect(catalogue).toEqual([]);
});

test("AI settings show what is unavailable, and the privacy choice and spending cap are kept", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	await open(page, "/dashboard/settings/ai");
	await expect(page.getByRole("heading", { name: "Where AI runs" })).toBeVisible();
	await expect(page.getByText("No local model is set up on this server")).toBeVisible();
	await expect(page.getByText("No working connection, so AI features are unavailable")).toBeVisible();

	const localOnly = page.getByRole("switch", { name: /Local models only/ });
	await expect(localOnly).not.toBeChecked();
	await localOnly.click();
	await expect(localOnly).toBeChecked();

	const cap = page.getByRole("textbox", { name: "Monthly spending cap (US dollars)" });
	await cap.fill("5");
	await page.getByRole("button", { name: "Save cap" }).click();
	await expect(page.getByText(/Estimated this month: \$0\.00 of \$5\.00\./)).toBeVisible();

	await page.reload();
	await expect(localOnly).toBeChecked();
	await expect(cap).toHaveValue("5");
	expect(await serious(page)).toEqual([]);
	await page.setViewportSize({ width: 390, height: 844 });
	expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
	expect(catalogue).toEqual([]);
});

test("a described search is read back before it changes anything, and can be undone", async ({ authPage: page }) => {
	const catalogue = watchCatalogue(page);
	await open(page, "/dashboard/discover");
	await page.getByRole("radio", { name: "Search" }).click();
	await page.getByRole("button", { name: "Describe what you want instead" }).click();
	await page.getByRole("textbox", { name: "Describe what you want" }).fill("Remote data internships in London");
	await page.getByRole("button", { name: "Read filters" }).click();
	await expect(page.getByText("Read by simple word rules, not a model.", { exact: false })).toBeVisible();
	expect(await serious(page)).toEqual([]);

	await page.getByRole("button", { name: "Use these filters" }).click();
	const undo = page.getByRole("button", { name: "Undo: bring back my earlier filters" });
	await expect(undo).toBeVisible();
	await undo.click();
	await expect(undo).toHaveCount(0);
	expect(catalogue).toEqual([]);
});
