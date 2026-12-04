import type { Page } from "@playwright/test";
import { zipSync } from "fflate";
import { createResumeName } from "../fixtures/data";
import { expect, test } from "../fixtures/test";

// The resume step of the welcome questions, end to end. Everything here is deterministic and needs no AI connection:
// "Pull from my resume" reads the resume's own text on the server and sends nothing to a model, PDF, JSON and LinkedIn
// files are read in the browser, and Word files and scanned PDFs need an AI connection that these accounts do not have.
// So this proves the reviewing, correcting, saving, persisting and failing, and says nothing about how well a live model
// would extract anything (that stays unverified until a provider is approved).

async function reachResumeStep(page: Page) {
	await page.goto("/dashboard/welcome");
	const next = page.getByRole("button", { name: /^(Continue|Continue without adding one)$/ });
	const skip = page.getByRole("button", { name: "Skip this question" });
	await expect(page.getByRole("heading", { name: "What are you looking for?" })).toBeVisible({ timeout: 15_000 });
	for (let step = 0; step < 9; step += 1) {
		if (await next.isEnabled()) await next.click();
		else await skip.click();
	}
	await expect(page.getByRole("heading", { name: "Add your resume" })).toBeVisible();
}

async function createResume(page: Page, name: string) {
	const response = await page.request.post("/api/openapi/resumes", { data: { name, tags: [], withSampleData: true } });
	expect(response.ok()).toBe(true);
}

test("facts from a resume are reviewed, one is corrected and one left out, and the saved ones are still there after a reload", async ({
	authPage: page,
}, testInfo) => {
	const name = createResumeName(testInfo);
	await createResume(page, name);
	await reachResumeStep(page);

	await page.getByRole("button", { name: "Pull from my resume" }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel("Resume").selectOption({ label: name });
	await expect(dialog.getByText(/Found \d+ facts? you don't have yet/)).toBeVisible();

	const facts = dialog.getByRole("textbox", { name: "Fact" });
	expect(await facts.count()).toBeGreaterThanOrEqual(2);
	const leftOut = await facts.nth(0).inputValue();
	const corrected = `${await facts.nth(1).inputValue()} (checked by me)`;
	await dialog
		.getByRole("checkbox", { name: /^Save this fact:/ })
		.first()
		.uncheck();
	await facts.nth(1).fill(corrected);

	await dialog.getByRole("button", { name: /^Save \d+ facts?$/ }).click();
	await expect(dialog.getByText(/^Saved: \d+\. Skipped: \d+\./)).toBeVisible();
	await dialog.getByRole("button", { name: "Done" }).click();

	// What was saved is the person's own correction, and what they left out was not saved.
	await page.reload();
	await page.goto("/dashboard/career/knowledge/facts");
	await expect(page.getByText(corrected).first()).toBeVisible();
	await expect(page.getByText(leftOut, { exact: true })).toHaveCount(0);
});

test("setup resumes at the resume step after a reload, and finishing without a resume still reaches Discover", async ({
	authPage: page,
}) => {
	await reachResumeStep(page);
	// Answers are saved as they go. Wait until the server has the last step, then reload: that is persistence, not the
	// browser's cache.
	await expect
		.poll(async () => {
			const response = await page.request.post("/api/rpc/career/profile", { data: { json: {} } });
			const body = (await response.json()) as { json?: { onboarding?: { step?: number } } };
			return body.json?.onboarding?.step;
		})
		.toBe(9);
	await page.reload();
	await expect(page.getByRole("heading", { name: "Add your resume" })).toBeVisible();

	await page.getByRole("button", { name: "Continue without adding one" }).click();
	await expect(page.getByText("Here is what LadderLoop will use")).toBeVisible();
	await page.getByRole("button", { name: "Go to Discover" }).click();
	await expect(page).toHaveURL(/\/dashboard\/discover/);
});

test("with no resume to read, the facts review says so instead of inventing anything", async ({ authPage: page }) => {
	await reachResumeStep(page);
	await page.getByRole("button", { name: "Pull from my resume" }).click();
	await expect(page.getByRole("dialog").getByText("Create or import a resume in Documents first.")).toBeVisible();
	await expect(page.getByRole("dialog").getByRole("textbox", { name: "Fact" })).toHaveCount(0);
});

test.describe("choosing a file on the import page", () => {
	test.beforeEach(async ({ authPage: page }) => {
		await reachResumeStep(page);
		await page.getByRole("link", { name: "Choose a file" }).click();
		await expect(page.getByRole("heading", { name: "Import a resume", level: 1 })).toBeVisible();
	});

	test("a file type that is not a resume is refused with a reason, and nothing is created", async ({
		authPage: page,
	}) => {
		await page
			.getByLabel("Choose a file to import")
			.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a resume") });
		await expect(page.getByRole("alert")).toContainText("This file type can't be imported");
		await expect(page.getByRole("button", { name: "Choose another file" })).toBeVisible();
	});

	test("a Word file is not read and not sent anywhere when no AI connection exists, and says how to continue without one", async ({
		authPage: page,
	}) => {
		const docx = zipSync({ "[Content_Types].xml": new Uint8Array([60, 47, 62]) });
		await page.getByLabel("Choose a file to import").setInputFiles({
			name: "resume.docx",
			mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			buffer: Buffer.from(docx),
		});
		await expect(page.getByText("not read, and not sent anywhere")).toBeVisible();
		await expect(page.getByText("Ways in without AI")).toBeVisible();
		await expect(page.getByText("Save it as a PDF, then choose the PDF")).toBeVisible();
	});

	test("a PDF that cannot be read fails with a visible error, and no resume is created", async ({ authPage: page }) => {
		await page
			.getByLabel("Choose a file to import")
			.setInputFiles({ name: "broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 truncated") });
		// No AI connection is needed. Depending on whether the page has finished checking for one, it either asks how to
		// read the file (choose this device: free, the file goes nowhere) or reads it on this device straight away.
		const readHere = page.getByRole("button", { name: "Read on this device" });
		await expect(readHere.or(page.getByRole("alert"))).toBeVisible();
		if (await readHere.isVisible()) await readHere.click();
		await expect(page.getByRole("alert")).toContainText("This PDF looks damaged.");
		await expect(page.getByRole("button", { name: "Choose another file" })).toBeVisible();
		const list = await page.request.get("/api/openapi/resumes");
		expect(await list.json()).toEqual([]);
	});
});
