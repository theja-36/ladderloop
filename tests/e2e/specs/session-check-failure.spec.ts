import { expect, test } from "../fixtures/test";

// The session is checked before React mounts, so a refused check once left the HTML loader spinning with no message.
const refusals = [
	{ status: 429, heading: "Too many requests", button: "Try again" },
	{ status: 500, heading: "This page didn't load", button: "Reload" },
];

for (const { status, heading, button } of refusals) {
	test(`a ${status} from the session check shows a message and recovers on retry`, async ({ authPage: page }) => {
		const sessionCheck = "**/api/auth/get-session**";
		await page.route(sessionCheck, (route) => route.fulfill({ status, json: { message: "Refused" } }));
		await page.goto("/dashboard/documents");

		await expect(page.getByRole("heading", { name: heading })).toBeVisible();
		await expect(page.locator("#initial-loader")).toBeHidden();

		await page.unroute(sessionCheck);
		await page.getByRole("button", { name: button }).click();

		await expect(page).toHaveURL(/\/dashboard\/documents/);
		await expect(page.getByRole("heading", { name: "Documents", level: 1 })).toBeVisible();
	});
}
