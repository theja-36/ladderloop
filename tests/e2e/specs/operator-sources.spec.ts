import type { Page } from "@playwright/test";
import { createSyntheticSource, deleteSyntheticSource, makeOperator, sourcePausedAt } from "../fixtures/db";
import { expect, test } from "../fixtures/test";

// Pausing a job source, in the browser. Sources are shared by every account, so only an operator (role "admin", set in the
// database by the fixture below; there is no in-app way to grant it) may pause one. The source is a made-up row with no
// registry approval, so nothing can read it; no real source is involved. The credential-type cases (API key, OAuth
// bearer) are covered, each on its own, by the API integration suite.

const LABEL = "E2E fictional board (not a real source)";
/** Tests run in parallel and sources are shared, so each test finds its own source by a label of its own. */
const labelFor = (token: string) => `${LABEL} ${token}`;

async function openCoverage(page: Page, label: string) {
	await page.goto("/dashboard/discover");
	const skip = page.getByRole("button", { name: "Skip setup for now" });
	const welcome = await skip.waitFor({ state: "visible", timeout: 15_000 }).then(
		() => true,
		() => false,
	);
	if (welcome) await skip.click();
	await page.getByRole("button", { name: "What's covered" }).first().click();
	const row = page.getByRole("listitem").filter({ hasText: label });
	await expect(row).toBeVisible();
	return row;
}

/** A fictional source for the length of one test, removed afterwards. */
async function withSource(token: string, run: (sourceId: string, label: string) => Promise<void>) {
	const label = labelFor(token);
	const sourceId = await createSyntheticSource(`e2e-${token}`, label);
	try {
		await run(sourceId, label);
	} finally {
		await deleteSyntheticSource(sourceId);
	}
}

test("an ordinary account sees the source but has no control, and the server refuses it", async ({
	authPage: page,
}, testInfo) => {
	await withSource(`${testInfo.workerIndex}-${Date.now()}`, async (sourceId, label) => {
		const row = await openCoverage(page, label);
		await expect(row.getByText("Waiting for the owner's approval")).toBeVisible();
		await expect(row.getByRole("button", { name: "Pause reading" })).toHaveCount(0);

		const response = await page.request.post("/api/rpc/discover/sources/setPaused", {
			data: { json: { id: sourceId, paused: true } },
		});
		expect(response.status()).toBe(403);
		expect(await sourcePausedAt(sourceId)).toBeNull();
	});
});

test("an operator can pause and resume it, and the page says what resuming does and does not do", async ({
	authPage: page,
	account,
}, testInfo) => {
	await withSource(`${testInfo.workerIndex}-${Date.now()}`, async (sourceId, label) => {
		await makeOperator(account.email);
		const row = await openCoverage(page, label);

		await row.getByRole("button", { name: "Pause reading" }).click();
		await expect(row.getByRole("button", { name: "Resume reading" })).toBeVisible();
		await expect(row.getByText("Resuming only makes this source eligible again")).toBeVisible();
		await expect.poll(() => sourcePausedAt(sourceId)).not.toBeNull();

		await row.getByRole("button", { name: "Resume reading" }).click();
		await expect(row.getByRole("button", { name: "Pause reading" })).toBeVisible();
		await expect.poll(() => sourcePausedAt(sourceId)).toBeNull();
		// Resuming does not approve it: it is still waiting for the owner.
		await expect(row.getByText("Waiting for the owner's approval")).toBeVisible();
	});
});
