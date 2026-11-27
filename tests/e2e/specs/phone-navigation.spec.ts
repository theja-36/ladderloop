import { expect, test } from "../fixtures/test";

// The phone tab bar: five destinations, one marked current, every target at least 44 px, and the bar never hides the
// content behind it. Reached from the keyboard as well as by touch.

test.use({ viewport: { width: 390, height: 844 } });

test("the phone tab bar names five destinations, marks the current one and keeps 44 px targets", async ({
	authPage: page,
}) => {
	// A new account is taken to setup when it first opens Discover, so finish that first.
	await page.goto("/dashboard/discover");
	const skip = page.getByRole("button", { name: "Skip setup for now" });
	if (
		await skip.waitFor({ state: "visible", timeout: 15_000 }).then(
			() => true,
			() => false,
		)
	) {
		await expect(async () => {
			if (await skip.isVisible()) await skip.click({ timeout: 2000 });
			await expect(page.getByRole("heading", { name: "Discover", level: 1 })).toBeVisible({ timeout: 6000 });
		}).toPass({ timeout: 40_000 });
	}
	await page.goto("/dashboard/applications");
	const nav = page.getByRole("navigation", { name: "Main" });
	await expect(nav).toBeVisible();
	const links = nav.getByRole("link");
	await expect(links).toHaveCount(5);
	await expect(nav.getByRole("link", { name: /Applications/ })).toHaveAttribute("aria-current", "page");
	for (const link of await links.all()) {
		const box = await link.boundingBox();
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
	}
	// Keyboard: the bar is reachable and activates a destination.
	await nav.getByRole("link", { name: /Discover/ }).focus();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\/dashboard\/discover/);
	await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /Discover/ })).toHaveAttribute(
		"aria-current",
		"page",
	);
});

test("every list beside the pipeline keeps the tab bar", async ({ authPage: page }) => {
	for (const path of ["queue", "readiness", "updates"]) {
		await page.goto(`/dashboard/applications/${path}`);
		await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
	}
});
