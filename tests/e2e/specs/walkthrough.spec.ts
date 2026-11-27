import { expect, test } from "../fixtures/test";

// Captures the owner-review screenshots (docs/review/walkthrough.md) from a real run with synthetic data only. It writes
// files rather than asserting behavior, so it runs only when asked: CAPTURE_WALKTHROUGH=1. Without it the suite reports
// it as skipped, which is the intended state.
test.skip(process.env.CAPTURE_WALKTHROUGH !== "1", "Only runs to refresh the owner-review screenshots");
test.describe.configure({ timeout: 180_000 });

const OUT = process.env.WALKTHROUGH_DIR ?? "docs/review/screenshots";

test("capture the main workflows", async ({ authPage: page, browser }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	const shot = async (name: string) => {
		await page.waitForLoadState("load");
		await page.waitForTimeout(1200);
		await page.screenshot({ path: `${OUT}/${name}.png`, animations: "disabled" });
	};

	// 1. The public front page, signed out.
	const visitor = await browser.newContext({ viewport: { width: 1280, height: 800 } });
	const front = await visitor.newPage();
	await front.goto("/");
	await expect(front.getByRole("heading", { level: 1 })).toBeVisible();
	await front.waitForTimeout(800);
	await front.screenshot({ path: `${OUT}/01-front-page.png`, fullPage: true, animations: "disabled" });
	await visitor.close();

	// Seed a believable workspace.
	const post = async (path: string, data: object) =>
		(await (await page.request.post(`/api/openapi${path}`, { data })).json()) as never;
	await post("/applications", {
		company: "Northwind Analytics",
		role: "Data Analyst",
		location: "Berlin",
		status: "applied",
		targetCountry: "DE",
		jobDescription: "Synthetic posting for a data analyst.",
	});
	await post("/applications", {
		company: "Example Labs",
		role: "Marketing Intern",
		opportunityKind: "internship",
		targetCountry: "DE",
		deadline: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10),
		jobDescription: "Synthetic internship posting.",
	});
	const offerApp = (await post("/applications", { company: "Pound Co", role: "Engineer", status: "offer" })) as string;
	const offerApp2 = (await post("/applications", { company: "Euro Co", role: "Engineer", status: "offer" })) as string;
	const offer = (applicationId: string, currency: string, period: string, base: number) =>
		post("/career/offers", {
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
		});
	await offer(offerApp, "GBP", "month", 5200);
	await offer(offerApp2, "EUR", "year", 65000);
	const resume = (await post("/resumes", { name: "Dana Example resume", tags: [], withSampleData: true })) as string;
	const letter = (await post("/cover-letters", {
		name: "Letter to Example Labs",
		recipient: "Hiring team",
		content: "<p>Dear team,</p><p>I would like to apply for the marketing internship.</p>",
	})) as { id: string };

	// 2. The Save a job dialog, filled in by hand.
	await page.goto("/dashboard/applications?create=true");
	await page
		.getByRole("textbox", { name: "Job link or posting text" })
		.fill("Data Analyst Intern at Example Labs (Berlin). Apply by 1 March 2027. 1,200 EUR per month.");
	await page.getByRole("textbox", { name: "Role", exact: true }).fill("Data Analyst Intern");
	await page.getByRole("textbox", { name: "Company", exact: true }).fill("Example Labs");
	await page.getByRole("button", { name: "Mark it as an internship" }).click();
	await page.getByLabel("Country of the role").selectOption("DE");
	await page.getByLabel("Application deadline").fill("2027-03-01");
	await page.getByLabel("Minimum").fill("1200");
	await page.getByLabel("Currency").selectOption("EUR");
	await page.getByLabel("Period").selectOption("month");
	await shot("02-save-a-job");

	// 2b. A link is only a reference.
	await page.goto("/dashboard/applications?create=true");
	await page
		.getByRole("textbox", { name: "Job link or posting text" })
		.fill("https://jobs.example.test/labs/analyst-1");
	await expect(page.getByTestId("link-not-read-notice")).toBeVisible();
	await shot("03-link-is-a-reference");

	// 3. The list with its Jobs and Internships filters, and a saved internship's details.
	await page.goto("/dashboard/applications");
	await expect(page.getByText("Marketing Intern").first()).toBeVisible();
	await shot("04-applications-list");
	const list = (await (await page.request.get("/api/openapi/applications")).json()) as { id: string; role: string }[];
	const intern = list.find((row) => row.role === "Marketing Intern");
	if (intern) {
		await page.goto(`/dashboard/applications/${intern.id}?details=true`);
		await expect(page.getByTestId("fact-kind")).toBeVisible();
		await shot("05-application-details-and-provenance");
		await page.goto(`/dashboard/applications/${intern.id}/debrief`);
		await shot("06-debrief-without-ai");
		await page.goto(`/dashboard/applications/${intern.id}/prepare`);
		await shot("07-interview-prep");
	}

	// 4. Documents: a resume in the editor, and a cover letter.
	await page.goto(`/builder/${resume}`);
	await page.waitForTimeout(2500);
	await shot("08-resume-editor");
	await page.goto(`/builder/letter/${letter.id}`);
	await page.waitForTimeout(2500);
	await shot("09-cover-letter-editor");

	// 5. Offers in their own currencies, the country settings, and the plan page.
	await page.goto("/dashboard/career/offers");
	await shot("10-offers-original-currencies");
	await page.goto("/dashboard/career/knowledge/preferences");
	await shot("11-countries-and-coverage-note");
	await page.goto("/dashboard/settings/plan");
	await expect(page.getByTestId("billing-availability")).toBeVisible();
	await shot("12-plan-and-billing-not-set-up");
});
