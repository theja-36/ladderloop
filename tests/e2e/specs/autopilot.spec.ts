import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../fixtures/test";

// Autopilot only prepares (D-077, D-082): it is off until the person turns it on, signed in, and the kill switch is a
// tap away. This journey sends nothing and submits nothing: no listing is prepared here, and the inbox stays empty.

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

test("turns autopilot on from the app, pauses it with the kill switch and resumes it", async ({ authPage: page }) => {
	const outbound: string[] = [];
	page.on("request", (request) => {
		const url = new URL(request.url());
		if (url.protocol.startsWith("http") && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
			outbound.push(url.hostname);
	});

	await page.goto("/dashboard/autopilot");
	const state = page.getByTestId("autopilot-state");
	await expect(state).toHaveText("Off");
	await expect(page.getByText("Nothing is ready yet. Autopilot is off, so nothing is being prepared.")).toBeVisible();

	const axe = await new AxeBuilder({ page }).withTags(TAGS).analyze();
	expect(axe.violations.map((violation) => violation.id)).toEqual([]);

	// Switched on from the settings panel, which a signed-in session is the only way to do.
	await page.getByRole("switch", { name: "Autopilot" }).click();
	await page.getByRole("button", { name: "Save settings" }).click();
	await expect(state).toHaveText("On");

	await page.getByRole("button", { name: "Pause autopilot" }).click();
	await expect(state).toHaveText("Paused");
	await expect(page.getByRole("button", { name: "Look for matches now" })).toBeHidden();

	await page.reload();
	await expect(page.getByTestId("autopilot-state")).toHaveText("Paused");
	await page.getByRole("button", { name: "Resume autopilot" }).click();
	await expect(page.getByTestId("autopilot-state")).toHaveText("On");

	expect(outbound).toEqual([]);
});
