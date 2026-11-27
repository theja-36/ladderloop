// @vitest-environment happy-dom
import type { ApplicationPacket } from "@reactive-resume/schema/applications/autofill";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { FillSheetPanel } from "./fill-sheet-panel";

beforeAll(() => i18n.loadAndActivate({ locale: "en", messages: {} }));
afterEach(cleanup);

const approvedAt = new Date().toISOString();
const packet = (targetUrl: string): ApplicationPacket => ({
	format: "reactive-resume-application-packet",
	version: 1,
	approvedAt,
	review: {
		selection: { applicationId: "a1", targetUrl, includeContact: false, answerIds: [], letterWords: null },
		fingerprint: "a".repeat(64),
		application: { id: "a1", company: "Fictional Tools", role: "Engineer" },
		contact: null,
		profileRevision: null,
		profileReviewedAt: null,
		experience: "Fictional Tools, Engineer",
		letterText: "",
		answers: [
			{
				id: "answer-1",
				revision: 1,
				question: "Do you need visa sponsorship?",
				answer: "No",
				source: "manual",
				scope: "application",
				reviewedAt: approvedAt,
			},
		],
		documents: [],
	},
	documents: [],
});

const mount = (targetUrl: string) =>
	render(
		<I18nProvider i18n={i18n}>
			<FillSheetPanel packet={packet(targetUrl)} />
		</I18nProvider>,
	);

it("previews each field, names what it leaves out and copies only the sheet", async () => {
	const user = userEvent.setup();
	const written = vi.spyOn(navigator.clipboard, "writeText");
	mount("https://jobs.lever.co/fictional/role/apply");
	expect(screen.getByText("Work history")).toBeVisible();
	expect(screen.getByText("Fictional Tools, Engineer")).toBeVisible();
	expect(screen.getByText(/never fills this kind of question: Do you need visa sponsorship\?/)).toBeVisible();
	await user.click(screen.getByRole("button", { name: "Copy fill sheet" }));
	await waitFor(() => expect(written).toHaveBeenCalledOnce());
	const sheet = JSON.parse(written.mock.calls[0]?.[0] ?? "");
	expect(sheet.format).toBe("lol-fill-sheet");
	expect(JSON.stringify(sheet.fields)).not.toContain("visa");
});

it("says an unsupported site is for copying by hand and offers no sheet", () => {
	mount("https://example.com/apply");
	expect(screen.getByText("Copy this one by hand")).toBeVisible();
	expect(screen.queryByRole("button", { name: "Copy fill sheet" })).toBeNull();
});
