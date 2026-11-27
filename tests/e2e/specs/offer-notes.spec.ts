import { expect, test } from "../fixtures/test";

// Private negotiation notes on an offer, on the production build. Synthetic employer and pay.

test("keeps negotiation notes with the offer", async ({ authPage: page }) => {
	const created = await page.request.post("/api/openapi/applications", {
		data: { company: "Fictional Co", role: "Engineer" },
	});
	expect(created.ok(), await created.text()).toBe(true);
	const applicationId = (await created.json()) as string;
	const offer = await page.request.post("/api/openapi/career/offers", {
		data: { applicationId, currency: "EUR", period: "year", base: 50_000, variable: null },
	});
	expect(offer.ok(), await offer.text()).toBe(true);

	await page.goto("/dashboard/career/offers");
	await page.getByLabel(/What to ask for, your reasons and your limit/).fill("Ask about a later start date.");
	await page.getByRole("button", { name: "Save notes" }).click();
	await expect(page.getByRole("button", { name: "Save notes" })).toBeDisabled();
	await page.reload();
	await expect(page.getByLabel(/What to ask for/)).toHaveValue("Ask about a later start date.");
	await page.setViewportSize({ width: 375, height: 800 });
	// The header rearranges itself after the resize.
	await expect
		.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
		.toBeLessThanOrEqual(0);
});
