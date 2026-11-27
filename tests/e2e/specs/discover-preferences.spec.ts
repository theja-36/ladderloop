import type { Page } from "@playwright/test";
import { request as playwrightRequest } from "@playwright/test";
import { createAuthenticatedContext } from "../fixtures/auth";
import { createAccount } from "../fixtures/data";
import { deleteE2EUser } from "../fixtures/db";
import { expect, test } from "../fixtures/test";

// Private discovery choices in a real browser: following and hiding an employer, and setting a listing aside with or
// without a reason. They need the synthetic sample listings (FLAG_ENABLE_SAMPLE_LISTINGS=true), whose employers are
// made up. What these choices do is stated in docs/product-v2/discover-preferences.md: they change only the signed-in
// person's own lists. They send no alerts and nothing is shown to an employer or another account.

const SAMPLES = process.env.FLAG_ENABLE_SAMPLE_LISTINGS === "true";

async function openSearch(page: Page) {
	await page.goto("/dashboard/discover");
	const skip = page.getByRole("button", { name: "Skip setup for now" });
	const search = page.getByRole("radio", { name: "Search" });
	const welcome = await skip.waitFor({ state: "visible", timeout: 15_000 }).then(
		() => true,
		() => false,
	);
	if (welcome) {
		await expect(async () => {
			if (await skip.isVisible()) await skip.click({ timeout: 2000 });
			await expect(search).toBeVisible({ timeout: 6000 });
		}).toPass({ timeout: 40_000 });
	}
	await search.click();
}

const listing = (page: Page, title: string) => page.getByRole("button", { name: new RegExp(title) }).first();
const detail = (page: Page) => page.getByRole("complementary", { name: "Listing details" });

async function openFilters(page: Page) {
	await page.getByRole("button", { name: "Filters", exact: true }).first().click();
	return page.getByRole("dialog");
}

test.describe("employer preferences", () => {
	test.skip(!SAMPLES, "needs FLAG_ENABLE_SAMPLE_LISTINGS=true on the server");

	test("following an employer is kept after a reload, listed with a way to undo it, and can be undone", async ({
		authPage: page,
	}) => {
		await openSearch(page);
		await listing(page, "Marketing Coordinator").click();
		const follow = detail(page).getByRole("button", { name: "Follow Copperleaf Foods" });
		await follow.click();
		const following = detail(page).getByRole("button", { name: "Following Copperleaf Foods" });
		await expect(following).toHaveAttribute("aria-pressed", "true");

		await page.reload();
		await expect(page.getByRole("radio", { name: "Search" })).toBeVisible();
		await page.getByRole("radio", { name: "Search" }).click();
		await listing(page, "Marketing Coordinator").click();
		await expect(detail(page).getByRole("button", { name: "Following Copperleaf Foods" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		await expect(detail(page).getByText("Following this employer")).toBeVisible();

		// The filters panel lists it, so it can be found and cleared away from the listing.
		const panel = await openFilters(page);
		await expect(panel.getByText("Copperleaf Foods")).toBeVisible();
		await expect(panel.getByText("(following)")).toBeVisible();
		await page.keyboard.press("Escape");

		// Following does not promise alerts: the page says what it does.
		await page.goto("/dashboard/settings/alerts");
		await expect(page.getByText(/It does not send alerts or check anything on its own/)).toBeVisible();
		await expect(page.getByText("Copperleaf Foods")).toBeVisible();

		await page.goto("/dashboard/discover");
		await page.getByRole("radio", { name: "Search" }).click();
		await listing(page, "Marketing Coordinator").click();
		await detail(page).getByRole("button", { name: "Following Copperleaf Foods" }).click();
		await expect(detail(page).getByRole("button", { name: "Follow Copperleaf Foods" })).toHaveAttribute(
			"aria-pressed",
			"false",
		);
	});

	test("hiding an employer removes its listings from results, survives a reload, and can be cleared", async ({
		authPage: page,
	}) => {
		await openSearch(page);
		await expect(listing(page, "Marketing Coordinator")).toBeVisible();
		await listing(page, "Marketing Coordinator").click();
		await detail(page).getByRole("button", { name: "Hide Copperleaf Foods" }).click();
		await expect(page.getByRole("button", { name: /Marketing Coordinator/ })).toHaveCount(0);
		// Other employers are untouched.
		await expect(listing(page, "Product Designer")).toBeVisible();

		await page.reload();
		await page.getByRole("radio", { name: "Search" }).click();
		await expect(listing(page, "Product Designer")).toBeVisible();
		await expect(page.getByRole("button", { name: /Marketing Coordinator/ })).toHaveCount(0);

		// Recovery: the filters panel names the hidden employer and clears it.
		const panel = await openFilters(page);
		await expect(panel.getByText("(hidden)")).toBeVisible();
		await panel
			.getByRole("listitem")
			.filter({ hasText: "Copperleaf Foods" })
			.getByRole("button", { name: "Clear" })
			.click();
		await page.keyboard.press("Escape");
		await expect(listing(page, "Marketing Coordinator")).toBeVisible();
	});

	test("a listing can be set aside with a private reason or without one, and brought back", async ({
		authPage: page,
	}) => {
		await openSearch(page);
		await listing(page, "Customer Success Associate").click();
		await detail(page).getByRole("button", { name: "Not relevant" }).click();
		await expect(
			detail(page).getByText("Optional. This only shapes your own lists and is never shown to anyone."),
		).toBeVisible();
		await detail(page).getByRole("button", { name: "Wrong level" }).click();
		await expect(page.getByRole("button", { name: /Customer Success Associate/ })).toHaveCount(0);

		await page.getByRole("radio", { name: "Set aside" }).click();
		await listing(page, "Customer Success Associate").click();
		await expect(detail(page).getByText("You said: wrong level.")).toBeVisible();
		await detail(page).getByRole("button", { name: "Bring back" }).click();
		await expect(page.getByRole("button", { name: /Customer Success Associate/ })).toHaveCount(0);

		// Without a reason: nothing is recorded or shown.
		await page.getByRole("radio", { name: "Search" }).click();
		await listing(page, "Operations Analyst").click();
		await detail(page).getByRole("button", { name: "Not relevant" }).click();
		await detail(page).getByRole("button", { name: "Skip, just set aside" }).click();
		await page.getByRole("radio", { name: "Set aside" }).click();
		await listing(page, "Operations Analyst").click();
		await expect(detail(page).getByText(/You said:/)).toHaveCount(0);
		await expect(detail(page).getByRole("button", { name: "Bring back" })).toBeVisible();
	});

	test("these choices are private: another account sees none of them", async ({
		authPage: page,
		baseURL,
		browser,
	}, testInfo) => {
		await openSearch(page);
		await listing(page, "Marketing Coordinator").click();
		await detail(page).getByRole("button", { name: "Hide Copperleaf Foods" }).click();
		await listing(page, "Product Designer").click();
		await detail(page).getByRole("button", { name: "Follow Harbour Street Studio" }).click();
		await listing(page, "Customer Success Associate").click();
		await detail(page).getByRole("button", { name: "Not relevant" }).click();
		await detail(page).getByRole("button", { name: "Pay" }).click();
		const mine = await page.request.get("/api/openapi/discover/employers");
		expect(mine.ok()).toBe(true);

		const bob = createAccount(testInfo);
		const bobRequest = await playwrightRequest.newContext({ baseURL: String(baseURL) });
		const bobContext = await createAuthenticatedContext(browser, bobRequest, bob, String(baseURL));
		try {
			const bobPage = await bobContext.newPage();
			await openSearch(bobPage);
			// Bob still sees the employer Alice hid and the listing Alice set aside, and neither is marked.
			await expect(listing(bobPage, "Marketing Coordinator")).toBeVisible();
			await expect(listing(bobPage, "Customer Success Associate")).toBeVisible();
			await listing(bobPage, "Product Designer").click();
			await expect(detail(bobPage).getByRole("button", { name: "Follow Harbour Street Studio" })).toHaveAttribute(
				"aria-pressed",
				"false",
			);
			await bobPage.getByRole("radio", { name: "Set aside" }).click();
			await expect(bobPage.getByRole("button", { name: /Customer Success Associate/ })).toHaveCount(0);
			const body = await bobPage.request.get("/api/openapi/discover/employers");
			expect(await body.text()).not.toContain("Copperleaf");
			expect(await body.text()).not.toContain("Harbour");
		} finally {
			await bobContext.close();
			await bobRequest.dispose();
			await deleteE2EUser(bob);
		}
	});

	test("the controls work from the keyboard", async ({ authPage: page }) => {
		await openSearch(page);
		await listing(page, "Marketing Coordinator").focus();
		await page.keyboard.press("Enter");
		const follow = detail(page).getByRole("button", { name: "Follow Copperleaf Foods" });
		await follow.focus();
		await expect(follow).toBeFocused();
		await page.keyboard.press("Enter");
		await expect(detail(page).getByRole("button", { name: "Following Copperleaf Foods" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		// The reason chips are reachable by Tab, and Space picks one.
		const notRelevant = detail(page).getByRole("button", { name: "Not relevant" });
		await notRelevant.focus();
		await page.keyboard.press("Space");
		await page.keyboard.press("Tab");
		await expect(detail(page).getByRole("button", { name: "Not my field" })).toBeFocused();
	});

	test("on a phone the same controls work from the listing sheet", async ({ authPage: page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await openSearch(page);
		await listing(page, "Marketing Coordinator").click();
		const sheet = page.getByRole("dialog");
		await sheet.getByRole("button", { name: "Hide Copperleaf Foods" }).click();
		await expect(page.getByRole("button", { name: /Marketing Coordinator/ })).toHaveCount(0);
		await page.getByRole("button", { name: "Filters", exact: true }).first().click();
		await expect(page.getByRole("dialog").getByText("(hidden)")).toBeVisible();
		await page
			.getByRole("dialog")
			.getByRole("listitem")
			.filter({ hasText: "Copperleaf Foods" })
			.getByRole("button", { name: "Clear" })
			.click();
	});
});
