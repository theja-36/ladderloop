import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { formFillInvocation } from "../fixtures/form-fill";
import { expect, test } from "../fixtures/test";

// The product-v3 screens in the production build: pasted email updates, outreach drafts, portfolio, project evidence,
// readiness, employers and credits. Everything typed here is synthetic. Nothing is sent, published or read from outside.

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const SAMPLES = process.env.FLAG_ENABLE_SAMPLE_LISTINGS === "true";

async function serious(page: Page) {
	// Colours mid-transition measure as failures; wait for the page to stop moving first.
	await page
		.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"), undefined, {
			timeout: 4000,
		})
		.catch(() => {});
	// Base UI's dialog focus guards are unnamed role="button" spans in WebKit, there for VoiceOver. Nothing else is left out.
	const results = await new AxeBuilder({ page }).withTags(TAGS).exclude("[data-base-ui-focus-guard]").analyze();
	return results.violations
		.filter((v) => v.impact === "serious" || v.impact === "critical")
		.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

/** A new account is sent to the welcome questions on first visit; skip them, then open the page asked for. */
async function open(page: Page, path: string) {
	await page.goto(path);
	const skip = page.getByRole("button", { name: "Skip setup for now" });
	const welcome = await skip.waitFor({ state: "visible", timeout: 8000 }).then(
		() => true,
		() => false,
	);
	if (!welcome) return;
	await expect(async () => {
		if (await skip.isVisible()) await skip.click({ timeout: 2000 });
		await expect(skip).toHaveCount(0, { timeout: 6000 });
	}).toPass({ timeout: 40_000 });
	await page.goto(path);
}

const sidewaysOverflow = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

function watchCatalogue(page: Page) {
	const warnings: string[] = [];
	page.on("console", (message) => {
		if (/uncompiled message|missing message/i.test(message.text())) warnings.push(message.text());
	});
	return warnings;
}

/** Accessible at full width, and nothing pushes a phone sideways. */
async function checkScreen(page: Page) {
	expect(await serious(page)).toEqual([]);
	const size = page.viewportSize();
	await page.setViewportSize({ width: 390, height: 844 });
	// The layout needs a moment after the resize. Short enough that a lasting overflow still fails.
	await expect.poll(() => sidewaysOverflow(page), { timeout: 2000 }).toBeLessThanOrEqual(0);
	if (size) await page.setViewportSize(size);
}

async function createApplication(page: Page, data: Record<string, unknown>) {
	const created = await page.request.post("/api/openapi/applications", { data });
	await expect(created).toBeOK();
}

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test.describe.configure({ timeout: 120_000 });

test("a pasted employer message suggests a status, and only the person's confirmation moves it", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	await createApplication(page, { company: "Example Labs", role: "Data Analyst", status: "applied" });
	await open(page, "/dashboard/applications/updates");
	const message = page.getByRole("textbox", { name: "Message" });

	await message.fill("Your weekly job digest. Recommended jobs for you. Manage your job alerts.");
	await page.getByRole("button", { name: "Read message" }).click();
	await expect(page.getByText("Nothing here clearly says an application moved. Nothing was saved.")).toBeVisible();

	await message.fill(
		"From: Recruiting <jobs@examplelabs.test>\nSubject: Example Labs, Data Analyst\n\nWe would like to invite you to an interview for the Data Analyst role.",
	);
	await page.getByRole("button", { name: "Read message" }).click();
	const waiting = page.getByRole("list", { name: "Suggestions waiting for you" });
	await expect(waiting).toContainText("Looks like: Interview");
	await expect(message).toHaveValue("");
	await checkScreen(page);

	const status = async () => {
		const list = await (await page.request.get("/api/openapi/applications")).json();
		return (list as { company: string; status: string }[]).find((entry) => entry.company === "Example Labs")?.status;
	};
	expect(await status()).toBe("applied");

	const choose = waiting.getByRole("combobox", { name: "Application" });
	if ((await choose.inputValue()) === "") await choose.selectOption({ index: 1 });
	await waiting.getByRole("button", { name: "Confirm" }).click();
	await expect(page.getByText("You moved it to Interview", { exact: false })).toBeVisible();
	expect(await status()).toBe("interview");
	expect(catalogue).toEqual([]);
});

test("outreach needs a checked address and an approval of the exact text, and offers no way to send", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	await createApplication(page, { company: "Example Labs", role: "Data Analyst", status: "saved" });
	await open(page, "/dashboard/career/outreach");
	await expect(page.getByText("LadderLoop can't send email", { exact: false })).toBeVisible();

	const form = page.getByRole("form", { name: "Add a contact" });
	await form.getByRole("textbox", { name: "Name" }).fill("Priya Example");
	await form.getByRole("textbox", { name: "Company" }).fill("Example Labs");
	await form.getByRole("textbox", { name: "Email address" }).fill("priya@examplelabs.test");
	await form.getByRole("textbox", { name: "Where did you get this address?" }).fill("Their page on the company site");
	await expect(form.getByRole("button", { name: "Add contact" })).toBeDisabled();
	await form.getByRole("checkbox").click();
	await form.getByRole("button", { name: "Add contact" }).click();

	await page.getByText("Start a draft to Priya Example").click();
	await page.getByRole("button", { name: "Start draft" }).click();
	const contacts = page.getByRole("list", { name: "Your contacts" });
	await expect(contacts.getByText("Fill in or remove the parts in [square brackets].")).toBeVisible();
	await expect(contacts.getByRole("button", { name: "Approve this exact text" })).toBeDisabled();

	// The contact card has its own "Message" boxes; the draft's is the only one on this page.
	await contacts
		.getByRole("textbox", { name: "Message" })
		.fill("Hello Priya,\n\nCould you spare ten minutes to tell me about the analyst team?\n\nSynthetic Person");
	await contacts.getByRole("button", { name: "Save changes" }).click();
	await contacts.getByRole("button", { name: "Approve this exact text" }).click();
	await expect(contacts.getByRole("button", { name: "Copy" })).toBeVisible();
	await expect(contacts.getByRole("button", { name: /^Send/ })).toHaveCount(0);
	await checkScreen(page);

	// An opt-out voids the approval and is remembered.
	await contacts.getByRole("button", { name: "Don't write to them" }).click();
	await expect(contacts.getByRole("button", { name: "Copy" })).toHaveCount(0);
	await expect(contacts.getByText("You marked this person as not to be written to.")).toBeVisible();
	expect(catalogue).toEqual([]);
});

test("a contact needs no address, and its referral and follow-up show up in readiness", async ({ authPage: page }) => {
	const catalogue = watchCatalogue(page);
	await open(page, "/dashboard/career/outreach");
	const form = page.getByRole("form", { name: "Add a contact" });
	await form.getByRole("textbox", { name: "Name" }).fill("Noor Example");
	await form.getByRole("textbox", { name: "Company" }).fill("Example Labs");
	await form.getByRole("combobox", { name: "How you know them" }).selectOption("alumni");
	await form.getByRole("combobox", { name: "Referral" }).selectOption("to-ask");
	await form.getByLabel("Follow up on (optional)").fill("2026-01-05");
	await form.getByRole("button", { name: "Add contact" }).click();

	const contacts = page.getByRole("list", { name: "Your contacts" });
	await expect(contacts.getByText("Referral: to ask")).toBeVisible();
	// With no confirmed address there is nothing to draft to.
	await expect(contacts.getByText("Start a draft to Noor Example")).toHaveCount(0);
	await contacts.getByRole("button", { name: "Edit details" }).click();
	const edit = page.getByRole("form", { name: "Edit Noor Example" });
	await edit.getByRole("combobox", { name: "Referral" }).selectOption("asked");
	await edit.getByRole("button", { name: "Save contact" }).click();
	await expect(contacts.getByText("Referral: asked")).toBeVisible();
	await checkScreen(page);

	await open(page, "/dashboard/applications/readiness");
	await expect(page.getByRole("link", { name: "Noor Example · Example Labs" })).toBeVisible();
	await expect(page.getByText("Overdue")).toBeVisible();
	expect(catalogue).toEqual([]);
});

test("a saved email file is opened in the browser and sent only when the person asks", async ({ authPage: page }) => {
	const sent: string[] = [];
	page.on("request", (request) => {
		if (request.method() !== "GET") sent.push(request.postData() ?? "");
	});
	await open(page, "/dashboard/applications/updates");
	await page.getByLabel("Or open a saved email (.eml)").setInputFiles({
		name: "synthetic.eml",
		mimeType: "message/rfc822",
		buffer: Buffer.from(
			"From: Hiring <people@example.test>\r\nSubject: Next step\r\n\r\nWe would like to invite you to an interview next week.\r\n",
		),
	});
	const box = page.getByRole("textbox", { name: "Message" });
	await expect(box).toHaveValue(/Subject: Next step[\s\S]*invite you to an interview/);
	expect(sent.join(" ")).not.toContain("invite you to an interview");
	await page.getByRole("button", { name: "Read message" }).click();
	await expect(page.getByRole("list", { name: "Suggestions waiting for you" })).toContainText("Looks like: Interview");
});

test("a typed project and a confirmed fact become a private portfolio that can be downloaded and deleted", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	await open(page, "/dashboard/career/evidence");
	await expect(page.getByText("Reading from GitHub is switched off on this server", { exact: false })).toBeVisible();
	await page.getByRole("textbox", { name: "Repository address" }).fill("https://github.com/example-person/sales-model");
	await page.getByRole("textbox", { name: "Short description" }).fill("A synthetic forecasting exercise");
	await page.getByRole("textbox", { name: "Languages, separated by commas" }).fill("Python, SQL");
	await page.getByRole("button", { name: "Save what I typed" }).click();
	await expect(page.getByRole("list", { name: /Skills the words of .*sales-model support/ })).toContainText("Python");

	await page
		.getByRole("textbox", { name: "What did you do on this? Write it yourself." })
		.fill("I wrote the forecasting queries for a course project.");
	await page.getByRole("button", { name: /Add to facts/ }).click();
	await expect(page.getByText("Added to your facts")).toBeVisible();
	await checkScreen(page);

	await page.getByRole("link", { name: "Use these in your portfolio" }).click();
	await page.getByRole("textbox", { name: "Your name, as it should appear" }).fill("Synthetic Person");
	await page.getByRole("checkbox", { name: /sales-model/ }).click();
	await page.getByRole("button", { name: "Build preview" }).click();
	const preview = page.getByRole("article", { name: "Portfolio preview" });
	await expect(preview).toContainText("I wrote the forecasting queries for a course project.");
	await expect(preview).toContainText("sales-model");
	await checkScreen(page);

	const downloading = page.waitForEvent("download");
	await page.getByRole("button", { name: "Download HTML" }).click();
	const file = await downloading;
	const html = await readFile(await file.path(), "utf8");
	expect(html).toContain("Synthetic Person");
	expect(html).toContain("default-src 'none'");
	expect(html).not.toContain("<script");

	// Printing renders the same file in a frame; the app's security policy must not blank it.
	await page.evaluate(() => {
		const seen: string[] = [];
		(window as unknown as { printed: string[] }).printed = seen;
		new MutationObserver((records) => {
			for (const node of records.flatMap((record) => [...record.addedNodes]))
				if (node instanceof HTMLIFrameElement)
					node.addEventListener("load", () => seen.push(node.contentDocument?.body.textContent ?? ""));
		}).observe(document.body, { childList: true });
	});
	await page.getByRole("button", { name: "Print or save as PDF" }).click();
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { printed: string[] }).printed.join(" ")))
		.toContain("Synthetic Person");

	await page.getByRole("button", { name: "Delete portfolio" }).click();
	await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
	await expect(page.getByRole("button", { name: "Build preview" })).toBeVisible();
	expect(catalogue).toEqual([]);
});

test("readiness lists what is left and the dates ahead, and Plan shows credits without a price", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	await createApplication(page, {
		company: "Example Labs",
		role: "Graduate Data Analyst",
		status: "saved",
		deadline: inDays(5),
	});
	await open(page, "/dashboard/applications/readiness");
	await expect(page.getByRole("link", { name: "Example Labs · Graduate Data Analyst" }).first()).toBeVisible();
	await expect(page.getByText("Application closes")).toBeVisible();
	await page.getByRole("checkbox", { name: /Graduate, intern and entry-level only/ }).click();
	await expect(page.getByText("Application closes")).toBeVisible();
	await checkScreen(page);

	await page.goto("/dashboard/settings/plan");
	await expect(page.getByTestId("credit-summary")).toContainText("No credit limit is set on this server");
	await expect(page.getByText("Billing isn't set up on this server", { exact: false })).toBeVisible();
	await checkScreen(page);
	expect(catalogue).toEqual([]);
});

test("employers come only from listings held, and following and a private note are kept", async ({
	authPage: page,
}) => {
	test.skip(!SAMPLES, "needs sample listings");
	const catalogue = watchCatalogue(page);
	await open(page, "/dashboard/discover");
	await page.getByRole("navigation", { name: "Discover pages" }).getByRole("link", { name: "Employers" }).click();
	const list = page.getByRole("list", { name: "Employers" });
	await expect(list.getByText("Sample", { exact: true }).first()).toBeVisible();
	await checkScreen(page);
	await list.getByRole("link").first().click();
	// Countries are named, never shown as their two-letter codes.
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	await expect(page.getByRole("main").getByText(/, [A-Z]{2} ·/)).toHaveCount(0);

	await page.getByRole("button", { name: "Follow", exact: true }).click();
	await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
	await page.getByRole("textbox", { name: "Your private note" }).fill("Ask about the graduate intake.");
	await page.getByRole("checkbox", { name: "I'd call this a startup" }).click();
	await page.getByRole("button", { name: "Save note" }).click();
	// Reloading before the save returns would cancel it, and test nothing.
	await expect(page.getByText("Saved", { exact: true })).toBeVisible();
	await page.reload();
	await expect(page.getByRole("textbox", { name: "Your private note" })).toHaveValue("Ask about the graduate intake.");
	await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
	await checkScreen(page);
	expect(catalogue).toEqual([]);
});

test("without sample data, Employers says so instead of inventing companies", async ({ authPage: page }) => {
	test.skip(SAMPLES, "sample listings are switched on in this run");
	await open(page, "/dashboard/discover/employers");
	await expect(page.getByRole("heading", { name: "No employers yet" })).toBeVisible();
	await checkScreen(page);
});

test("without AI, each requirement is checked by words and a letter is built from the person's own sentences", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	const fact = await page.request.post("/api/openapi/career/facts", {
		data: {
			text: "I built SQL dashboards for a student society.",
			category: "accomplishment",
			source: { kind: "manual", id: "", quote: "I built SQL dashboards for a student society." },
		},
	});
	await expect(fact).toBeOK();
	const letter = await (
		await page.request.post("/api/openapi/cover-letters", {
			data: { name: "Northwind letter", recipient: "Hiring team", content: "<p></p>" },
		})
	).json();
	const created = await page.request.post("/api/openapi/applications", {
		data: {
			company: "Northwind",
			role: "Data Analyst",
			status: "saved",
			coverLetterId: letter.id,
			jobDescription:
				"Requirements\n- Experience with SQL and dashboards\n- Knowledge of Kubernetes\n- A can-do attitude",
		},
	});
	await expect(created).toBeOK();
	const application = await created.json();
	const applicationId = typeof application === "string" ? application : application.id;

	await open(page, `/dashboard/applications/${applicationId}/fit`);
	await page.getByRole("button", { name: "Check each requirement" }).click();
	await expect(page.getByText("requirements have evidence").first()).toBeVisible();
	await expect(page.getByText("Experience with SQL and dashboards").first()).toBeVisible();
	await expect(page.getByText("For you to judge")).toBeVisible();
	await checkScreen(page);

	await page.goto("/dashboard/applications/readiness");
	await expect(page.getByRole("heading", { name: /kubernetes/i })).toBeVisible();
	await expect(page.getByRole("link", { name: /^Record a project:/ }).first()).toBeVisible();
	await checkScreen(page);

	await page.goto(`/builder/letter/${letter.id}`);
	await page.getByText("Build from your facts, without AI").click();
	await page.getByRole("checkbox", { name: /SQL dashboards/ }).click();
	await page.getByRole("button", { name: "Preview", exact: true }).click();
	const built = page.getByRole("region", { name: "Built text" });
	await expect(built).toContainText("I built SQL dashboards for a student society.");
	await built.getByRole("button", { name: "Use this text" }).click();
	await page.getByRole("button", { name: "Check the letter" }).click();
	await expect(page.getByText("Still to fill in:", { exact: false }).first()).toBeVisible();
	await expect(page.getByRole("button", { name: "Keep as reviewed" })).toHaveCount(0);
	expect(await serious(page)).toEqual([]);

	const editor = page.locator('[contenteditable="true"]', { hasText: "I built SQL dashboards" }).first();
	await editor.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.type("Dear Northwind, I built SQL dashboards for a student society.");
	await page.getByRole("button", { name: "Check the letter" }).click();
	await expect(page.getByText("No unfilled part", { exact: false })).toBeVisible();
	await page.getByRole("button", { name: "Keep as reviewed" }).click();
	await expect(page.getByText("Kept as a reviewed version in History.")).toBeVisible();
	const versions = await (await page.request.get(`/api/openapi/cover-letters/${letter.id}/versions`)).json();
	expect(JSON.stringify(versions)).toContain("Reviewed");
	expect(catalogue).toEqual([]);
});

test("without AI, a confirmed fact becomes a reviewed resume line and the earlier resume is kept", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	const sentence = "I ran a Kubernetes cluster for a student society.";
	const fact = await page.request.post("/api/openapi/career/facts", {
		data: { text: sentence, category: "accomplishment", source: { kind: "manual", id: "", quote: sentence } },
	});
	await expect(fact).toBeOK();
	const resumeId = (await (
		await page.request.post("/api/openapi/resumes", { data: { name: "Fictional analyst resume", tags: [] } })
	).json()) as string;
	const patched = await page.request.patch(`/api/openapi/resumes/${resumeId}`, {
		data: {
			operations: [
				{
					op: "add",
					path: "/sections/experience/items/-",
					value: {
						id: "society",
						hidden: false,
						company: "Example Society",
						position: "Volunteer",
						location: "",
						period: "",
						website: { url: "", label: "", inlineLink: false },
						description: "<ul><li><p>Wrote the weekly report.</p></li></ul>",
						roles: [],
					},
				},
			],
		},
	});
	await expect(patched).toBeOK();
	const created = await page.request.post("/api/openapi/applications", {
		data: {
			company: "Northwind",
			role: "Platform Intern",
			status: "saved",
			resumeId,
			jobDescription: "Requirements\n- Experience with Kubernetes",
		},
	});
	await expect(created).toBeOK();
	const application = await created.json();
	const applicationId = typeof application === "string" ? application : application.id;
	const description = async () =>
		(await (await page.request.get(`/api/openapi/resumes/${resumeId}`)).json()).data.sections.experience.items[0]
			.description as string;

	await open(page, `/builder/${resumeId}?mode=check&checkTab=match&applicationId=${applicationId}`);
	await page.getByText("How this is checked, and what it can't tell you").click();
	await expect(page.getByText("Rubric lol-jd-terms, version 1.", { exact: false })).toBeVisible();
	await page.getByText("Add from your facts, without AI").click();
	const edits = page.getByRole("list", { name: "Proposed edits" });
	await expect(edits).toContainText(sentence);
	expect(await description()).not.toContain("Kubernetes");
	expect(await serious(page)).toEqual([]);

	await edits.getByRole("button", { name: /^Accept/ }).click();
	await expect.poll(description, { timeout: 20_000 }).toContain(sentence);
	await page.getByRole("button", { name: "Keep this version" }).click();
	await expect(page.getByText("Kept as a version in History.")).toBeVisible();
	const versions = JSON.stringify(await (await page.request.get(`/api/openapi/resumes/${resumeId}/versions`)).json());
	expect(versions).toContain("Before adding from facts");
	expect(versions).toContain("Tailored for Northwind");
	expect(catalogue).toEqual([]);
});

test("without AI, practice questions quote the posting and an answer's shape is checked", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	const created = await page.request.post("/api/openapi/applications", {
		data: {
			company: "Northwind",
			role: "Data Analyst",
			status: "interview",
			jobDescription: "Requirements\n- Experience explaining findings to non-technical people",
		},
	});
	await expect(created).toBeOK();
	const application = await created.json();
	const applicationId = typeof application === "string" ? application : application.id;

	await open(page, `/dashboard/applications/${applicationId}/practise`);
	await expect(page.getByText("From the posting")).toBeVisible();
	await expect(
		page.getByRole("heading", { name: /Experience explaining findings to non-technical people/ }),
	).toBeVisible();
	await page
		.getByRole("textbox", { name: "Your answer" })
		.fill("During my course project I built a short summary for the lecturer, which meant the group agreed on a plan.");
	await page.getByText("Check the structure, without AI").click();
	await expect(page.getByText("Says what you did")).toBeVisible();
	await expect(page.getByText("Says what came of it")).toBeVisible();
	await expect(page.getByText("Short for about 90 seconds spoken")).toBeVisible();
	await checkScreen(page);
	expect(catalogue).toEqual([]);
});

test("without AI, the coach answers from the person's records and names each one", async ({ authPage: page }) => {
	const catalogue = watchCatalogue(page);
	const created = await page.request.post("/api/openapi/applications", {
		data: { company: "Northwind", role: "Data Analyst", status: "saved", deadline: inDays(5) },
	});
	await expect(created).toBeOK();

	await open(page, "/dashboard/career/coach");
	const answers = page.getByRole("log", { name: "Answers" });
	const question = page.getByRole("textbox", { name: "Your question" });
	await question.fill("What about Northwind?");
	await page.getByRole("button", { name: "Ask", exact: true }).click();
	await expect(answers).toContainText("Data Analyst");
	await expect(answers.getByRole("link", { name: /Record: .*Northwind/ }).first()).toBeVisible();
	await page.getByRole("button", { name: "What dates are coming up?" }).click();
	await expect(answers).toContainText("Closing date");
	await question.fill("Write me a poem");
	await page.getByRole("button", { name: "Ask", exact: true }).click();
	await expect(answers).toContainText("I can't answer that without AI.");
	await checkScreen(page);
	expect(catalogue).toEqual([]);
});

test("a resume is translated by hand into a copy, with names and numbers checked", async ({ authPage: page }) => {
	const catalogue = watchCatalogue(page);
	const resumeId = (await (
		await page.request.post("/api/openapi/resumes", { data: { name: "Fictional resume", tags: [] } })
	).json()) as string;
	const patched = await page.request.patch(`/api/openapi/resumes/${resumeId}`, {
		data: { operations: [{ op: "add", path: "/summary/content", value: "<p>Analyst with 3 SQL projects.</p>" }] },
	});
	await expect(patched).toBeOK();

	await open(page, `/builder/${resumeId}`);
	await page.getByRole("button", { name: /Fictional resume/ }).click();
	await page.getByRole("menuitem", { name: /Translate/ }).click();
	await page.getByRole("button", { name: "Translate by hand" }).click();
	const dialog = page.getByRole("dialog");
	const line = dialog.getByRole("textbox", { name: /Summary/ });
	await line.fill("Analista con proyectos.");
	await expect(dialog.getByText("Not in your translation:", { exact: false })).toContainText("3");
	await line.fill("Analista con 3 proyectos de SQL.");
	await expect(dialog.getByText("Not in your translation:", { exact: false })).toHaveCount(0);
	expect(await serious(page)).toEqual([]);
	await dialog.getByRole("button", { name: "Save to the copy" }).click();
	await expect(page).not.toHaveURL(new RegExp(resumeId));
	const original = await (await page.request.get(`/api/openapi/resumes/${resumeId}`)).json();
	expect(original.data.summary.content).toContain("Analyst with 3 SQL projects.");
	const copyId = new URL(page.url()).pathname.split("/").pop();
	const copy = await (await page.request.get(`/api/openapi/resumes/${copyId}`)).json();
	expect(copy.data.summary.content).toContain("Analista con 3 proyectos de SQL.");
	expect(catalogue).toEqual([]);
});

test("a saved posting gets reasons to look closer and its sponsorship wording, and the list filters by it", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	const created = await page.request.post("/api/openapi/applications", {
		data: {
			company: "Northwind",
			role: "Data Analyst",
			status: "saved",
			targetCountry: "GB",
			jobDescription: "Our client needs an analyst. We are unable to offer visa sponsorship. Pay a deposit to start.",
		},
	});
	await expect(created).toBeOK();
	const application = await created.json();
	const applicationId = typeof application === "string" ? application : application.id;
	await createApplication(page, { company: "Contoso", role: "Intern", status: "saved" });

	await open(page, `/dashboard/applications/${applicationId}/fit`);
	const about = page.getByRole("region", { name: "About this posting" });
	await expect(about.getByText("It mentions a fee or deposit.")).toBeVisible();
	await expect(about.getByText("It doesn't name the employer.")).toBeVisible();
	await expect(about.getByText("don't show that a job is fake")).toBeVisible();
	const sponsorship = page.getByRole("region", { name: "Visa sponsorship evidence" });
	await expect(sponsorship.getByText("“We are unable to offer visa sponsorship.”")).toBeVisible();
	// With sample data on, an invented register stands in for the United Kingdom.
	await expect(
		sponsorship.getByText(
			SAMPLES ? "The employer's name isn't on" : "No sponsor register has been imported for United Kingdom",
		),
	).toBeVisible();
	await checkScreen(page);

	await open(page, "/dashboard/applications");
	const filter = page.getByRole("combobox", { name: "What the posting says about visa sponsorship" });
	await filter.selectOption("denies");
	await expect(page.getByRole("link", { name: /Northwind/ }).first()).toBeVisible();
	await expect(page.getByRole("link", { name: /Contoso/ })).toHaveCount(0);
	await filter.selectOption("silent");
	await expect(page.getByRole("link", { name: /Contoso/ }).first()).toBeVisible();
	await expect(page.getByRole("link", { name: /Northwind/ })).toHaveCount(0);
	await checkScreen(page);
	expect(catalogue).toEqual([]);
});

test("LinkedIn profile text is built from a resume, and the profile address is kept", async ({ authPage: page }) => {
	const catalogue = watchCatalogue(page);
	const resume = await page.request.post("/api/openapi/resumes", {
		data: { name: "Fictional resume", slug: "fictional-profile-text", tags: [], withSampleData: true },
	});
	await expect(resume).toBeOK();
	await open(page, "/dashboard/career/linkedin");
	await expect(page.getByRole("textbox", { name: "Headline" })).not.toHaveValue("");
	await expect(page.getByRole("textbox", { name: "About" })).not.toHaveValue("");

	const address = page.getByRole("textbox", { name: "Your profile address" });
	await address.fill("https://example.com/in/someone");
	await expect(page.getByText("That isn't a LinkedIn profile address.")).toBeVisible();
	await address.fill("linkedin.com/in/ada-example?utm=1");
	await page.getByRole("button", { name: "Save", exact: true }).click();
	await expect(address).toHaveValue("https://www.linkedin.com/in/ada-example");

	await page.getByRole("textbox", { name: "Their first name" }).fill("Sam");
	await expect(page.getByRole("textbox", { name: "Connection note" })).toHaveValue(/^Hello Sam,/);
	await checkScreen(page);

	// The helper's engine on a real React form: telling the page must change React's own state, not only the DOM.
	await page.getByRole("textbox", { name: "Their first name" }).fill("");
	const fill = (notify: boolean) =>
		page.evaluate(
			formFillInvocation(
				{
					targetUrl: page.url(),
					files: [],
					fields: [{ question: "Their first name", value: "Robin", source: "test" }],
					notify,
				},
				`notify-${notify}`,
			),
		);
	await fill(false);
	await expect(page.getByRole("textbox", { name: "Their first name" })).toHaveValue("");
	await fill(true);
	await expect(page.getByRole("textbox", { name: "Connection note" })).toHaveValue(/^Hello Robin,/);
	expect(catalogue).toEqual([]);
});

test("project details are filled from chosen files, saved with their origin and summarised", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	await open(page, "/dashboard/career/evidence");
	await page.getByRole("textbox", { name: "Repository address" }).fill("https://github.com/fictional/timetable");
	await page.getByLabel("Or fill from your project's files").setInputFiles([
		{ name: "README.md", mimeType: "text/markdown", buffer: Buffer.from("# Timetable\n\nPlans a week of classes.\n") },
		{
			name: "package.json",
			mimeType: "application/json",
			buffer: Buffer.from(JSON.stringify({ dependencies: { react: "1" }, devDependencies: { typescript: "1" } })),
		},
	]);
	await expect(page.getByRole("textbox", { name: "Short description" })).toHaveValue("Plans a week of classes.");
	await page
		.locator("form")
		.getByRole("button", { name: /Save|Add/ })
		.first()
		.click();
	await expect(page.getByText("From files you chose")).toBeVisible();
	await page.getByText("Project summary", { exact: true }).click();
	await expect(
		page.getByText("fictional/timetable: Plans a week of classes. It uses TypeScript. Topics: react, typescript."),
	).toBeVisible();
	await checkScreen(page);
	expect(catalogue).toEqual([]);
});

test("an approved packet previews each field for the helper and leaves sensitive answers to the person", async ({
	authPage: page,
	browserName,
}) => {
	const catalogue = watchCatalogue(page);
	const resume = await page.request.post("/api/openapi/resumes", {
		data: { name: "Packet resume", tags: [], withSampleData: true },
	});
	await expect(resume).toBeOK();
	const created = await page.request.post("/api/openapi/applications", {
		data: {
			company: "Example Labs",
			role: "Data Analyst",
			status: "saved",
			resumeId: (await resume.json()) as string,
			sourceUrl: "https://jobs.lever.co/example-labs/analyst/apply",
		},
	});
	await expect(created).toBeOK();
	const body = (await created.json()) as string | { id: string };
	await open(page, `/dashboard/applications/${typeof body === "string" ? body : body.id}/apply`);

	await page.getByRole("button", { name: "Review packet" }).click();
	const reviewed = page.getByRole("checkbox", { name: /I reviewed these fields/ });
	await expect(reviewed).toBeEnabled({ timeout: 30_000 });
	await reviewed.click();
	await page.getByRole("button", { name: "Approve and create packet" }).click();
	const panel = page.getByRole("region", { name: "Filling the form" });
	await expect(panel).toContainText("Work history", { timeout: 60_000 });
	expect(await serious(page)).toEqual([]);

	if (browserName === "chromium") await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await panel.getByRole("button", { name: "Copy fill sheet" }).click();
	if (browserName === "chromium") {
		await expect(page.getByText("Fill sheet copied.")).toBeVisible();
		const sheet = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
		expect(sheet).toMatchObject({
			format: "lol-fill-sheet",
			targetUrl: "https://jobs.lever.co/example-labs/analyst/apply",
		});
		expect(sheet).not.toHaveProperty("files");
	}
	await page.setViewportSize({ width: 390, height: 844 });
	await expect.poll(() => sidewaysOverflow(page), { timeout: 2000 }).toBeLessThanOrEqual(0);
	expect(catalogue).toEqual([]);
});

test("several applications are queued, approved one by one and taken, with no way to submit", async ({
	authPage: page,
}) => {
	const catalogue = watchCatalogue(page);
	const resume = await page.request.post("/api/openapi/resumes", {
		data: { name: "Queue resume", tags: [], withSampleData: true },
	});
	const resumeId = (await resume.json()) as string;
	await createApplication(page, {
		company: "Example Labs",
		role: "Data Analyst",
		status: "saved",
		resumeId,
		sourceUrl: "https://jobs.lever.co/example-labs/analyst",
	});
	await createApplication(page, { company: "Plain Co", role: "Tester", status: "saved" });
	await open(page, "/dashboard/applications/queue");
	await expect(page.getByText("LadderLoop submits nothing", { exact: false })).toBeVisible();

	await page.getByRole("checkbox", { name: "Data Analyst · Example Labs" }).click();
	await page.getByRole("checkbox", { name: "Tester · Plain Co" }).click();
	await page.getByRole("button", { name: "Add to queue" }).click();
	const analyst = page.getByRole("listitem", { name: "Data Analyst · Example Labs" });
	const tester = page.getByRole("listitem", { name: "Tester · Plain Co" });
	await expect(tester).toContainText("No resume chosen on the application.");
	await expect(tester.getByRole("button", { name: "Review and approve" })).toBeDisabled();
	await expect(analyst).toContainText("Needs review");
	await expect(page.getByRole("button", { name: /submit/i })).toHaveCount(0);
	await checkScreen(page);

	await analyst.getByRole("button", { name: "Review and approve" }).click();
	const reviewed = page.getByRole("checkbox", { name: /I reviewed these fields/ });
	await expect(reviewed).toBeEnabled({ timeout: 30_000 });
	await reviewed.click();
	await page.getByRole("button", { name: "Approve for the queue" }).click();
	await expect(analyst).toContainText("Approved", { timeout: 30_000 });

	await page.getByRole("button", { name: "Pause queue" }).click();
	await expect(analyst.getByRole("button", { name: "Take packet" })).toBeDisabled();
	await page.getByRole("button", { name: "Resume queue" }).click();
	await analyst.getByRole("button", { name: "Take packet" }).click();
	await expect(page.getByRole("region", { name: "Filling the form" })).toContainText("Work history", {
		timeout: 60_000,
	});
	await page.keyboard.press("Escape");
	await expect(analyst).toContainText("Taken");
	await expect(page.getByText("Taken in the last day: 1 of 10")).toBeVisible();
	await page.getByText("What happened").click();
	await expect(page.getByText("Taken: Data Analyst at Example Labs")).toBeVisible();

	await tester.getByRole("button", { name: "Remove" }).click();
	await expect(tester).toHaveCount(0);
	await checkScreen(page);
	expect(catalogue).toEqual([]);
});
