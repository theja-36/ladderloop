import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "../fixtures/test";

// The limits on a connected assistant, through the real MCP endpoint of the production build with a real API key.
// Synthetic only; nothing leaves this machine.

async function callTool(page: Page, key: string, name: string, args: Record<string, unknown>) {
	const response = await page.request.post("/mcp", {
		headers: { "x-api-key": key, cookie: "", accept: "application/json, text/event-stream" },
		data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
	});
	expect(response.status(), await response.text()).toBe(200);
	return (await response.json()).result as { isError?: boolean; content: { text: string }[] };
}

test("an assistant is refused until the owner approves the tool, sees no contact details, and every call is listed", async ({
	authPage: page,
}) => {
	await page.goto("/dashboard/settings/developer");
	await page.getByRole("button", { name: /^New key\b/ }).click();
	const dialog = page.getByRole("dialog", { name: "New API key" });
	await dialog.getByText("Read, write and delete", { exact: true }).click();
	await dialog.getByLabel("What's it for?").fill("Fictional assistant");
	const issued = page.waitForResponse((response) => response.url().endsWith("/api/rpc/auth/createApiKey"));
	await dialog.getByRole("button", { name: "Create key", exact: true }).click();
	const key: string = (await (await issued).json()).json.key;
	await dialog.getByRole("button", { name: "Done", exact: true }).click();

	const created = await callTool(page, key, "create_application", {
		company: "Fictional Co",
		role: "Engineer",
		notes: "Recruiter: pat@example.test",
	});
	expect(created.isError, created.content[0]?.text).toBeFalsy();
	const listed = await callTool(page, key, "list_applications", {});
	expect(listed.content[0]?.text).toContain("hidden@redacted.invalid");
	expect(listed.content[0]?.text).not.toContain("pat@example.test");

	const { id } = JSON.parse(created.content[0]?.text ?? "{}") as { id: string };
	const refused = await callTool(page, key, "delete_application", { id });
	expect(refused.isError).toBe(true);
	expect(refused.content[0]?.text).toContain("Assistant access");

	// The key itself may not widen the limits.
	const widened = await page.request.put("/api/openapi/assistant-access", {
		headers: { "x-api-key": key, cookie: "" },
		data: {
			write: true,
			destructive: true,
			external: true,
			hideContact: false,
			allowedTools: [],
			blockedTools: [],
		},
	});
	expect(widened.status()).toBe(403);

	await page.reload();
	const calls = page.getByRole("list", { name: "Recent calls" });
	await expect(calls.getByRole("listitem")).toHaveCount(3);
	await calls.getByRole("button", { name: "Allow delete_application" }).click();
	await page.getByRole("alertdialog").getByRole("button", { name: "Allow", exact: true }).click();
	await expect(page.getByRole("list", { name: "Tools you decided about" })).toContainText("delete_application");
	const deleted = await callTool(page, key, "delete_application", { id });
	expect(deleted.isError, deleted.content[0]?.text).toBeFalsy();

	const results = await new AxeBuilder({ page })
		.include("#assistant-access")
		.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
		.analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
	await page.setViewportSize({ width: 375, height: 800 });
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
	).toBeLessThanOrEqual(0);
});

test("AI settings say what can run without a model and report cost honestly when there is none", async ({
	authPage: page,
}) => {
	await page.goto("/dashboard/settings/ai");
	const routing = page.locator("#ai-routing");
	await expect(routing).toContainText("No local model is set up on this server");
	await routing.getByText(/What can run now/).click();
	await expect(routing.getByText("Search sentences")).toBeVisible();
	await expect(page.locator("#ai-costs")).toContainText("No AI request has been made");
	const results = await new AxeBuilder({ page })
		.include("#ai-routing")
		.include("#ai-costs")
		.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
		.analyze();
	expect(results.violations.map((violation) => violation.id)).toEqual([]);
	await page.setViewportSize({ width: 375, height: 800 });
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
	).toBeLessThanOrEqual(0);
});
