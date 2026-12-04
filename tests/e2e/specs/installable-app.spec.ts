import AxeBuilder from "@axe-core/playwright";
import { APP_NAME } from "@reactive-resume/utils/brand";
import { expect, test } from "../fixtures/test";

// The service worker of the production build: what it stores, and what a person sees without a connection.

test("keeps only the offline page, shows it without a connection, and returns when the connection does", async ({
	authPage: page,
	browserName,
}) => {
	// Playwright's offline switch doesn't reach a service worker's own requests in WebKit.
	test.skip(browserName !== "chromium", "offline emulation with a service worker is Chromium only");
	await page.goto("/dashboard/settings/preferences");
	await expect(page.getByText("It still needs a connection, and it isn't an app store app.")).toBeVisible();
	await page.evaluate(() => navigator.serviceWorker.ready);
	// The first page load isn't controlled; the next one is.
	await page.reload();
	await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

	const stored = await page.evaluate(async () => {
		const entries: string[] = [];
		for (const name of await caches.keys())
			for (const request of await (await caches.open(name)).keys()) entries.push(new URL(request.url).pathname);
		return entries;
	});
	expect(stored).toEqual(["/offline.html"]);

	await page.context().setOffline(true);
	await page.goto("/dashboard/applications");
	await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
	const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);

	await page.context().setOffline(false);
	await page.getByRole("link", { name: "Try again" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Applications" })).toBeVisible();
});

test("serves the manifest and worker, and the worker is re-checked on every release", async ({ request }) => {
	const worker = await request.get("/sw.js");
	expect(worker.ok()).toBe(true);
	expect(worker.headers()["cache-control"]).toBe("no-cache");
	const manifest = await (await request.get("/manifest.webmanifest")).json();
	expect(manifest.display).toBe("standalone");
	expect(manifest.name).toBe(APP_NAME);
});
