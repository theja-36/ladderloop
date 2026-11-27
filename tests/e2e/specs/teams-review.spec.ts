import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createAuthenticatedContext } from "../fixtures/auth";
import { createAccount } from "../fixtures/data";
import { deleteE2EUser } from "../fixtures/db";
import { createSampleResumeFromDashboard } from "../fixtures/resume";
import { expect, test } from "../fixtures/test";

// Two real accounts on the production build: invite, ask for a review, review it, read it back. Synthetic only.

async function checkPage(page: Page) {
	// The page fades in; measure contrast once it has.
	await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
	const results = await new AxeBuilder({ page })
		.include('[data-design="mw"]')
		.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
		.analyze();
	expect(
		results.violations.map(
			(violation) => `${violation.id}: ${violation.nodes[0]?.html} ${violation.nodes[0]?.failureSummary}`,
		),
	).toEqual([]);
	const size = page.viewportSize();
	await page.setViewportSize({ width: 375, height: 800 });
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
	).toBeLessThanOrEqual(0);
	if (size) await page.setViewportSize(size);
}

test("a member asks an invited team for a review, receives the comments and keeps contact details private", async ({
	authPage: owner,
	browser,
	playwright,
	baseURL,
}, testInfo) => {
	const second = { ...createAccount(testInfo), name: "Fictional Member" };
	second.username = `m_${second.username}`.slice(0, 64);
	second.email = `${second.username}@example.test`;
	const base = String(baseURL);
	const request = await playwright.request.newContext({ baseURL: base });
	const context = await createAuthenticatedContext(browser, request, second, base);
	try {
		const member = await context.newPage();

		await owner.goto("/dashboard/career/teams");
		await owner.getByLabel("Team name").fill("Fictional careers club");
		await owner.getByRole("button", { name: "Create team" }).click();
		await expect(owner.getByRole("heading", { level: 1, name: "Fictional careers club" })).toBeVisible();
		const invite = owner.getByRole("form", { name: "Invite someone" });
		await invite.getByLabel("Their sign-in email").fill(second.email);
		await invite.getByRole("button", { name: "Make invitation link" }).click();
		const link = await owner.getByLabel("Invitation link").inputValue();

		await member.goto(link);
		await member.getByRole("button", { name: "Join team" }).click();
		await expect(member.getByRole("heading", { level: 1, name: "Fictional careers club" })).toBeVisible();
		const teamUrl = member.url();
		// A member is offered no way to invite or change the team.
		await expect(member.getByRole("form", { name: "Invite someone" })).toHaveCount(0);
		await expect(member.getByRole("form", { name: "Team settings" })).toHaveCount(0);

		const resumeName = await createSampleResumeFromDashboard(member, testInfo);
		await member.goto(teamUrl);
		const ask = member.getByRole("form", { name: "Ask for a review" });
		await ask.getByLabel("Document").selectOption({ label: `Resume: ${resumeName}` });
		await ask.getByLabel("What should the reviewer look at?").fill("Is the summary clear?");
		await ask.getByLabel("Reviewer", { exact: true }).selectOption({ label: "E2E Test User" });
		await ask.getByRole("button", { name: "Ask for review" }).click();
		await expect(member.getByRole("heading", { level: 1, name: resumeName })).toBeVisible();
		await expect(member.getByText("Comments appear here once the review is delivered.")).toBeVisible();
		const reviewUrl = member.url();

		await owner.goto(reviewUrl);
		await expect(owner.getByText("Is the summary clear?")).toBeVisible();
		// The sample resume's email address is not part of what a reviewer reads.
		await expect(owner.locator('[data-design="mw"]')).not.toContainText(/[\w.]+@[\w-]+\.\w+/);
		await owner.getByLabel("Overall comment").fill("Lead with the outcome in your first line.");
		await owner.getByRole("button", { name: "Add comment" }).click();
		await expect(owner.getByText("Lead with the outcome in your first line.")).toBeVisible();
		await checkPage(owner);
		await owner.getByRole("button", { name: "Send review" }).click();
		await expect(owner.getByText("Delivered", { exact: true })).toBeVisible();

		await member.reload();
		await expect(member.getByText("Lead with the outcome in your first line.")).toBeVisible();
		await member.getByRole("button", { name: "Close review" }).click();
		await expect(member.getByText("Closed", { exact: true })).toBeVisible();

		await member.goto(teamUrl);
		await expect(member.getByRole("heading", { name: /Reviews/ })).toBeVisible();
		await checkPage(member);
		await owner.goto(teamUrl);
		await expect(owner.getByRole("form", { name: "Team settings" })).toBeVisible();
		await checkPage(owner);

		await member.getByRole("button", { name: "Leave team" }).click();
		await member.getByRole("alertdialog").getByRole("button", { name: "Leave team" }).click();
		await expect(member.getByText("You're not in a team yet.")).toBeVisible();
		await member.goto(reviewUrl);
		await expect(member.getByRole("alert")).toContainText("Couldn't load this.");
	} finally {
		await context.close();
		await request.dispose();
		await deleteE2EUser(second);
	}
});
