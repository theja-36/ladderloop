import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../fixtures/test";

// Discover against the production build. The listings in the sample source are made up and are shown only when the
// server runs with FLAG_ENABLE_SAMPLE_LISTINGS=true, so the journey below is opt-in (the local review environment turns
// the flag on). With the flag off, the first test proves nothing is invented to fill the page.

/** A new account is sent to the welcome questions first; skipping them lands on Discover. */
async function openDiscover(page: Page) {
	await page.goto("/dashboard/discover");
	const skip = page.getByRole("button", { name: "Skip setup for now" });
	const search = page.getByRole("radio", { name: "Search" });
	// The redirect to the welcome questions arrives after the first paint, and on a busy machine it can take several
	// seconds. Every account here is new, so wait for the skip button; only if it never comes is Discover the answer.
	const welcome = await skip.waitFor({ state: "visible", timeout: 15_000 }).then(
		() => true,
		() => false,
	);
	// Skipping saves the profile and then navigates, which can take a while on a busy machine. If the button is still
	// showing after a few seconds the click did not take (it was sent while the page was still starting), so click again.
	if (welcome) {
		await expect(async () => {
			if (await skip.isVisible()) await skip.click({ timeout: 2000 });
			await expect(search).toBeVisible({ timeout: 6000 });
		}).toPass({ timeout: 40_000 });
	}
	await expect(search).toBeVisible({ timeout: 20_000 });
}

const SAMPLES = process.env.FLAG_ENABLE_SAMPLE_LISTINGS === "true";

test("with no approved source and no sample data, Discover says so instead of inventing listings", async ({
	authPage: page,
}) => {
	test.skip(SAMPLES, "sample listings are switched on in this run");
	await openDiscover(page);
	await page.getByRole("button", { name: "What's covered" }).first().click();
	await expect(page.getByText("None yet. No job source has been approved")).toBeVisible();
	await expect(page.getByText("Sample listing")).toHaveCount(0);
});

test("skipping the welcome questions still lands on Discover when the save is slow", async ({ authPage: page }) => {
	// The save is held back for several seconds, as on a slow network or a busy server. Skipping must not bounce the
	// person back to the first question because Discover read the profile before the save arrived.
	await page.route("**/api/rpc/career/updateProfile", async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 4000));
		await route.continue();
	});
	await page.goto("/dashboard/discover");
	await page.getByRole("button", { name: "Skip setup for now" }).click({ timeout: 30_000 });
	await expect(page.getByRole("radio", { name: "Search" })).toBeVisible({ timeout: 20_000 });
	await expect(page.getByRole("button", { name: "Skip setup for now" })).toHaveCount(0);
	// And it stays there once the save has landed.
	await page.waitForTimeout(6000);
	await expect(page.getByRole("radio", { name: "Search" })).toBeVisible();
});

test("the welcome questions can be answered end to end, and Discover then says what it is matching on", async ({
	authPage: page,
}) => {
	await page.goto("/dashboard/welcome");
	const next = page.getByRole("button", { name: /^(Continue|Continue without adding one)$/ });
	const skip = page.getByRole("button", { name: "Skip this question" });
	const advance = async () => {
		if (await next.isEnabled()) await next.click();
		else await skip.click();
	};

	await page.getByRole("radio", { name: "An internship" }).check();
	await advance();
	await page.getByRole("textbox", { name: "Roles" }).fill("Data analyst");
	await page.getByRole("button", { name: "Add" }).first().click();
	await advance();
	await page.getByRole("radio", { name: "Student" }).check();
	await advance();
	await advance(); // where: nothing chosen, nothing guessed
	await page.getByRole("checkbox", { name: "Remote" }).check();
	await advance();
	await advance(); // pay is optional
	await page.getByRole("radio", { name: "I'm not sure yet" }).check();
	await advance();
	await advance(); // work authorization stays unshared
	await advance(); // employment type and start are optional
	await advance(); // resume is optional

	await expect(page.getByText("Here is what LadderLoop will use")).toBeVisible();
	await expect(page.getByText("Data analyst").first()).toBeVisible();
	await page.getByRole("button", { name: "Go to Discover" }).click();
	await expect(page).toHaveURL(/\/dashboard\/discover/);
	await expect(page.getByText("Matching on:")).toBeVisible();
	await expect(page.getByText("Data analyst").first()).toBeVisible();
});

test("digest email is off by default and cannot be switched on before the address is verified", async ({
	authPage: page,
}) => {
	await openDiscover(page);
	const toggle = page.getByRole("switch", { name: "Also email me these digests" });
	// Filters, saved searches and the digest setting live in one panel behind the Filters button on every screen size.
	await page.getByRole("button", { name: "Filters", exact: true }).first().click({ timeout: 30_000 });
	await expect(toggle).toBeVisible();
	await expect(toggle).not.toBeChecked();
	await expect(toggle).toBeDisabled();
	await expect(page.getByText("Verify your email address first")).toBeVisible();
});

test("sample listings are labelled, free of serious axe findings, and start a saved application", async ({
	authPage: page,
}) => {
	test.skip(!SAMPLES, "needs FLAG_ENABLE_SAMPLE_LISTINGS=true on the server");
	await openDiscover(page);
	await page.getByRole("radio", { name: "Search" }).click();
	await expect(page.getByText("sample listings made up for review")).toBeVisible();
	await expect(page.getByText("Sample listing").first()).toBeVisible();

	const list = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
	expect(list.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);

	await page
		.getByRole("button", { name: /Data Analyst/ })
		.first()
		.click();
	const sheet = page.getByRole("complementary", { name: "Listing details" });
	await expect(sheet.getByText("made-up listing")).toBeVisible();
	await expect(sheet.getByText("There is no score.")).toBeVisible();
	const detail = await new AxeBuilder({ page })
		.include("aside")
		.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
		.analyze();
	expect(detail.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);

	await sheet.getByRole("button", { name: "Start an application" }).click();
	await expect(page).toHaveURL(/\/dashboard\/applications\/[^/]+\/fit/);
	await expect(page.getByText("not applied yet")).toBeVisible();
});
