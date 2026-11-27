// @vitest-environment happy-dom

import type { GuideFinding } from "@reactive-resume/schema/guide";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { guideRuleSchema } from "@reactive-resume/schema/guide";

i18n.loadAndActivate({ locale: "en", messages: {} });

const { guideCopy } = await import("./copy");
const { ReadinessList } = await import("./readiness");

const finding = (rule: GuideFinding["rule"], extra: Partial<GuideFinding> = {}): GuideFinding => ({
	rule,
	level: "check",
	basis: "the-posting",
	target: null,
	detail: null,
	...extra,
});

describe("guide wording", () => {
	it("explains every rule, and promises nothing", () => {
		for (const rule of guideRuleSchema.options) {
			const copy = guideCopy(finding(rule, { detail: "2026-12-01" }), "en");
			expect(copy.title.length, rule).toBeGreaterThan(5);
			expect(copy.body.length, rule).toBeGreaterThan(20);
			expect(`${copy.title} ${copy.body}`, rule).not.toMatch(
				/\b(guaranteed|you are eligible|you qualify|will get|will pass)\b/i,
			);
		}
	});

	it("quotes the posting and keeps unknown sponsorship unknown", () => {
		expect(guideCopy(finding("sponsorship-denied", { detail: "No visa sponsorship." }), "en").body).toContain(
			"No visa sponsorship.",
		);
		expect(guideCopy(finding("sponsorship-unknown"), "en").body).toContain("Unknown isn't a no");
	});
});

describe("readiness list", () => {
	afterEach(cleanup);

	const view = (findings: GuideFinding[], dismissed: GuideFinding[] = []) => {
		const onDismiss = vi.fn();
		const onRestore = vi.fn();
		render(
			<I18nProvider i18n={i18n}>
				<ReadinessList
					readiness={{ findings, dismissed }}
					action={() => null}
					busy={false}
					onDismiss={onDismiss}
					onRestore={onRestore}
				/>
			</I18nProvider>,
		);
		return { onDismiss, onRestore };
	};

	it("shows each finding with its source and can set it aside", () => {
		const { onDismiss } = view([finding("resume-missing", { level: "fix", basis: "your-application" })]);
		expect(screen.getByText("No resume attached")).toBeTruthy();
		expect(screen.getByText("From this application")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Set aside: No resume attached" }));
		expect(onDismiss).toHaveBeenCalledWith("resume-missing");
	});

	it("does not call an application ready, and brings back what was set aside", () => {
		const { onRestore } = view([finding("answers-yourself", { level: "note" })], [finding("fit-not-checked")]);
		expect(screen.getByText(/isn't a guarantee/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "1 set aside" }));
		fireEvent.click(screen.getByRole("button", { name: "Bring back" }));
		expect(onRestore).toHaveBeenCalledWith("fit-not-checked");
	});
});
