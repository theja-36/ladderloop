import type { Page } from "@playwright/test";
import { request as playwrightRequest } from "@playwright/test";
import { createAuthenticatedContext } from "../fixtures/auth";
import { createAccount } from "../fixtures/data";
import { deleteE2EUser } from "../fixtures/db";
import { expect, test } from "../fixtures/test";

// The inherited application workspace (fit, apply, interview prep, practice, debrief, messages, library) exercised in a
// real browser with no AI provider configured: each screen must render, say what it needs when AI is missing instead
// of failing, make no failing server calls, and show another account nothing. What a model would produce is not
// tested here (it needs a provider: docs/external-dependencies.md E-3).

const TABS = ["", "fit", "apply", "prepare", "practise", "debrief", "messages", "saved"] as const;

function watch(page: Page) {
	const problems: string[] = [];
	page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
	page.on("console", (message) => {
		if (message.type() === "error") problems.push(`console: ${message.text()}`);
	});
	page.on("response", (response) => {
		if (response.url().includes("/api/") && response.status() >= 500)
			problems.push(`${response.status()} ${response.url()}`);
	});
	return problems;
}

test("every workspace tab renders for an owned job with no AI provider, without errors", async ({
	authPage: page,
}, testInfo) => {
	const created = await page.request.post("/api/openapi/applications", {
		data: {
			company: "Example Labs",
			role: "Data Analyst",
			jobDescription: "Synthetic posting. Build reports in SQL for the finance team.",
			opportunityKind: "job",
		},
	});
	await expect(created).toBeOK();
	const id: string = await created.json();
	const problems = watch(page);

	for (const tab of TABS) {
		await page.goto(`/dashboard/applications/${id}/${tab}`);
		await expect(page.getByRole("main").getByText("Example Labs").first()).toBeVisible();
		await page.waitForLoadState("networkidle");
		await page.screenshot({ path: testInfo.outputPath(`tab-${tab || "overview"}.png`), animations: "disabled" });
		const text = await page.locator("main").innerText();
		expect(text, `tab ${tab || "overview"}`).not.toMatch(
			/something went wrong|unexpected error|undefined|\[object Object\]|NaN/i,
		);
	}
	expect(problems).toEqual([]);
});

test("workspace tabs show another account nothing", async ({ authPage: page, baseURL, browser }, testInfo) => {
	const created = await page.request.post("/api/openapi/applications", {
		data: { company: "Private Co", role: "Secret Role" },
	});
	const id: string = await created.json();
	const bob = createAccount(testInfo);
	const bobRequest = await playwrightRequest.newContext({ baseURL: String(baseURL) });
	const bobContext = await createAuthenticatedContext(browser, bobRequest, bob, String(baseURL));
	try {
		const bobPage = await bobContext.newPage();
		for (const tab of TABS) {
			await bobPage.goto(`/dashboard/applications/${id}/${tab}`);
			await bobPage.waitForLoadState("networkidle");
			const text = await bobPage.locator("body").innerText();
			expect(text).not.toContain("Private Co");
			expect(text).not.toContain("Secret Role");
		}
	} finally {
		await bobContext.close();
		await bobRequest.dispose();
		await deleteE2EUser(bob);
	}
});
