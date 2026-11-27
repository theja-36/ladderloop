import { request as playwrightRequest } from "@playwright/test";
import { createAuthenticatedContext } from "../fixtures/auth";
import { createAccount } from "../fixtures/data";
import { deleteE2EUser } from "../fixtures/db";
import { expect, test } from "../fixtures/test";

// Inherited features that need no AI, exercised end to end with synthetic data: debrief notes, interview records,
// offers in their own currencies, and the cover-letter editor. Each also shows another account is refused. Anything a
// model would write is out of scope here (docs/external-dependencies.md E-3).

// The cover-letter editor waits for its page preview before saving; under several parallel browsers that can pass 30 s.
test.describe.configure({ timeout: 90_000 });

test("a debrief saves to the application's notes without AI, and survives a reload", async ({ authPage: page }) => {
	const created = await page.request.post("/api/openapi/applications", {
		data: { company: "Example Labs", role: "Data Analyst", status: "applied" },
	});
	const id: string = await created.json();
	await page.goto(`/dashboard/applications/${id}/debrief`);
	await expect(page.getByText("A review of your answer needs AI.")).toBeVisible();
	await page.getByLabel("What did they ask?").fill("Tell me about a time you found an error in a report.");
	await page
		.getByLabel("What did you say, as close as you remember?")
		.fill("I traced the mismatch to a join and fixed it.");
	await page.getByRole("button", { name: "Mixed" }).click();
	await page.getByRole("button", { name: "Save to notes" }).click();
	await expect
		.poll(async () =>
			JSON.stringify((await (await page.request.get(`/api/openapi/applications/${id}`)).json()).activity),
		)
		.toContain("found an error in a report");
	const saved = await (await page.request.get(`/api/openapi/applications/${id}`)).json();
	expect(JSON.stringify(saved.activity)).toContain("traced the mismatch");
	await page.reload();
	await expect(page.getByRole("heading", { name: "Debrief" })).toBeVisible();
});

test("an interview recorded on an application shows in interview prep and as the next step", async ({
	authPage: page,
}) => {
	const created = await page.request.post("/api/openapi/applications", {
		data: { company: "Example Labs", role: "Data Analyst", status: "applied" },
	});
	const id: string = await created.json();
	const at = new Date(Date.now() + 3 * 86_400_000).toISOString();
	const added = await page.request.post(`/api/openapi/applications/${id}/interviews`, {
		data: {
			at,
			kind: "technical",
			durationMinutes: 45,
			location: "Video call",
			notes: "",
			participants: [],
			audience: "panel",
			timezone: "UTC",
		},
	});
	await expect(added).toBeOK();
	await page.goto(`/dashboard/applications/${id}/prepare`);
	// Wait for the page to draw before asserting that something is absent; an absence check passes on an empty page, and
	// leaving while the page is still redirecting interrupts the next navigation.
	await expect(page.getByRole("heading", { name: "Interview prep" }).first()).toBeVisible();
	await expect(page.getByText("Add an interview to plan for it")).toHaveCount(0);
	await page.goto("/dashboard/applications");
	await expect(page.getByText(/Technical interview/).first()).toBeVisible();
	const detail = await (await page.request.get(`/api/openapi/applications/${id}`)).json();
	expect(
		detail.activity.some(
			(entry: { type: string; kind?: string }) => entry.type === "interview" && entry.kind === "technical",
		),
	).toBe(true);
});

test("offers keep their own currency and pay period and are never converted", async ({
	authPage: page,
	baseURL,
	browser,
}, testInfo) => {
	const mk = async (company: string) =>
		(await (
			await page.request.post("/api/openapi/applications", { data: { company, role: "Engineer", status: "offer" } })
		).json()) as string;
	const [eur, gbp] = [await mk("Euro Co"), await mk("Pound Co")];
	const offer = (applicationId: string, currency: string, base: number, period: string) =>
		page.request.post("/api/openapi/career/offers", {
			data: {
				applicationId,
				version: "written",
				currency,
				period,
				base,
				variable: null,
				variableConditions: "",
				equity: "",
				location: "",
				officeDays: null,
				leave: "",
				learning: null,
				respondBy: null,
			},
		});
	const first = await offer(eur, "EUR", 65000, "year");
	const second = await offer(gbp, "GBP", 5200, "month");
	await expect(first).toBeOK();
	await expect(second).toBeOK();
	await page.goto("/dashboard/career/offers");
	const body = page.locator("main");
	await expect(body).toContainText("Euro Co");
	await expect(body).toContainText("Pound Co");
	const text = await body.innerText();
	expect(text).toMatch(/65,000|65\.000/);
	expect(text).toMatch(/5,200|5\.200/);
	expect(text.toLowerCase()).not.toMatch(/equivalent|converted|exchange rate/);

	// Another account cannot attach an offer to this account's application, nor see these offers.
	const bob = createAccount(testInfo);
	const bobRequest = await playwrightRequest.newContext({ baseURL: String(baseURL) });
	const bobContext = await createAuthenticatedContext(browser, bobRequest, bob, String(baseURL));
	try {
		const attempt = await bobContext.request.post("/api/openapi/career/offers", {
			data: {
				applicationId: eur,
				version: "written",
				currency: "EUR",
				period: "year",
				base: 1,
				variable: null,
				variableConditions: "",
				equity: "",
				location: "",
				officeDays: null,
				leave: "",
				learning: null,
				respondBy: null,
			},
		});
		expect(attempt.ok() ? await attempt.json() : null).toBeNull();
		const list = await bobContext.request.get("/api/openapi/career/saved-items");
		if (list.ok()) expect(JSON.stringify(await list.json())).not.toContain("Euro Co");
	} finally {
		await bobContext.close();
		await bobRequest.dispose();
		await deleteE2EUser(bob);
	}
});

test("the cover-letter editor opens a letter, and what is typed is saved and reopens intact", async ({
	authPage: page,
}, testInfo) => {
	const created = await page.request.post("/api/openapi/cover-letters", {
		data: { name: "Intake letter", recipient: "Hiring team", content: "<p>Dear team,</p>" },
	});
	await expect(created).toBeOK();
	const letter = await created.json();
	await page.goto(`/builder/letter/${letter.id}`);
	await page.waitForLoadState("networkidle");
	await page.screenshot({ path: testInfo.outputPath("letter.png") });
	// The body editor holds the letter text (the recipient field is also editable, so pick by its content).
	const editable = page.locator('[contenteditable="true"]', { hasText: "Dear team" }).first();
	await expect(editable).toBeVisible();
	await editable.click();
	await page.keyboard.press("ControlOrMeta+End");
	await page.keyboard.type(" I would like to apply for the data analyst role.", { delay: 25 });
	await expect
		.poll(
			async () => JSON.stringify(await (await page.request.get(`/api/openapi/cover-letters/${letter.id}`)).json()),
			{ timeout: 30_000 },
		)
		.toContain("data analyst role.");
	await page.reload();
	await expect(page.getByRole("textbox", { name: "Letter body" })).toContainText("data analyst role");
});

// ---- Cover-letter save and reopen (docs/backlog.md B-3.5, D-028) -----------------------------------------------------
// Controlled timing: the browser's save request is held after the server has stored it, then the page is left, which is
// exactly the window that used to make a reopened letter claim "This letter changed in another tab".

const CHANGED_ELSEWHERE = "This letter changed in another tab";
const isLetterSave = (request: { method: () => string; postData: () => string | null; url: () => string }) =>
	request.method() === "POST" &&
	request.url().includes("/api/rpc") &&
	(request.postData() ?? "").includes("expectedRevision");

async function openLetter(page: import("@playwright/test").Page, id: string) {
	await page.goto(`/builder/letter/${id}`);
	const body = page.getByRole("textbox", { name: "Letter body" });
	await expect(body).toBeVisible();
	return body;
}

async function newLetter(page: import("@playwright/test").Page, name: string) {
	const created = await page.request.post("/api/openapi/cover-letters", {
		data: { name, recipient: "Hiring team", content: "<p>Dear team,</p>" },
	});
	await expect(created).toBeOK();
	return (await created.json()) as { id: string };
}

const serverBody = async (page: import("@playwright/test").Page, id: string) =>
	(await (await page.request.get(`/api/openapi/cover-letters/${id}`)).json()) as { content: string; revision: number };

test("reopening a letter while its last save's response was still on its way shows the text and no false conflict", async ({
	authPage: page,
}) => {
	const letter = await newLetter(page, "Held save");
	const body = await openLetter(page, letter.id);
	// Let the server store the save, but never deliver its response to the page.
	let stored: (() => void) | undefined;
	const reached = new Promise<void>((resolve) => (stored = resolve));
	await page.route("**/api/rpc/**", async (route) => {
		if (!isLetterSave(route.request())) return route.continue();
		await route.fetch();
		stored?.();
		await new Promise(() => {}); // the response is held for good: the page is about to be left
	});
	await body.click();
	await page.keyboard.press("ControlOrMeta+End");
	await page.keyboard.type(" I would like to apply for the data analyst role.", { delay: 15 });
	await reached;
	await expect.poll(async () => (await serverBody(page, letter.id)).content).toContain("data analyst role");
	await page.unroute("**/api/rpc/**");
	const savedRevision = (await serverBody(page, letter.id)).revision;
	await page.reload();
	const reopened = page.getByRole("textbox", { name: "Letter body" });
	await expect(reopened).toContainText("data analyst role");
	await page.waitForTimeout(2500);
	await expect(page.getByText(CHANGED_ELSEWHERE)).toHaveCount(0);
	// Editing carries on from the server's revision, and what is typed next is saved.
	await reopened.click();
	await page.keyboard.press("ControlOrMeta+End");
	await page.keyboard.type(" Thank you.", { delay: 15 });
	await expect
		.poll(async () => (await serverBody(page, letter.id)).content, { timeout: 30_000 })
		.toContain("Thank you.");
	expect((await serverBody(page, letter.id)).revision).toBeGreaterThan(savedRevision - 1);
});

test("a real edit from another tab is reported, this tab's text is kept, and the other tab's text is not overwritten", async ({
	authPage: page,
}) => {
	const letter = await newLetter(page, "Two tabs");
	const first = await openLetter(page, letter.id);
	const second = await page.context().newPage();
	const secondBody = await openLetter(second, letter.id);
	// Tab one saves.
	await first.click();
	await page.keyboard.press("ControlOrMeta+End");
	await page.keyboard.type(" From the first tab.", { delay: 15 });
	await expect
		.poll(async () => (await serverBody(page, letter.id)).content, { timeout: 30_000 })
		.toContain("From the first tab.");
	// Tab two, still on the old revision, types and tries to save.
	await secondBody.click();
	await second.keyboard.press("ControlOrMeta+End");
	await second.keyboard.type(" From the second tab.", { delay: 15 });
	await expect(second.getByText(CHANGED_ELSEWHERE)).toBeVisible({ timeout: 30_000 });
	// Nothing was silently overwritten, and the second tab still shows what its user typed.
	const server = await serverBody(page, letter.id);
	expect(server.content).toContain("From the first tab.");
	expect(server.content).not.toContain("From the second tab.");
	await expect(secondBody).toContainText("From the second tab.");
	await second.close();
});

test("a failed save keeps the text and the notice, and the next edit saves everything", async ({ authPage: page }) => {
	const letter = await newLetter(page, "Failing save");
	const body = await openLetter(page, letter.id);
	let failing = true;
	await page.route("**/api/rpc/**", (route) =>
		failing && isLetterSave(route.request()) ? route.abort("failed") : route.continue(),
	);
	await body.click();
	await page.keyboard.press("ControlOrMeta+End");
	await page.keyboard.type(" Written while the network fails.", { delay: 15 });
	await page.waitForTimeout(3000);
	expect((await serverBody(page, letter.id)).content).not.toContain("network fails");
	await expect(body).toContainText("Written while the network fails.");
	await expect(page.getByText(CHANGED_ELSEWHERE)).toHaveCount(0);
	// The network comes back; the next edit saves the earlier text too.
	failing = false;
	await page.keyboard.type(" And after.", { delay: 15 });
	await expect
		.poll(async () => (await serverBody(page, letter.id)).content, { timeout: 30_000 })
		.toContain("And after.");
	expect((await serverBody(page, letter.id)).content).toContain("Written while the network fails.");
});

test("leaving a letter straight after typing and coming back loses nothing", async ({ authPage: page }) => {
	const letter = await newLetter(page, "Rapid navigation");
	const body = await openLetter(page, letter.id);
	await body.click();
	await page.keyboard.press("ControlOrMeta+End");
	await page.keyboard.type(" Typed, then straight away elsewhere.", { delay: 10 });
	await page.goto("/dashboard/documents");
	await openLetter(page, letter.id);
	await expect(page.getByRole("textbox", { name: "Letter body" })).toContainText(
		"Typed, then straight away elsewhere.",
	);
	await page.waitForTimeout(2500);
	await expect(page.getByText(CHANGED_ELSEWHERE)).toHaveCount(0);
	await expect
		.poll(async () => (await serverBody(page, letter.id)).content, { timeout: 30_000 })
		.toContain("straight away elsewhere.");
});
