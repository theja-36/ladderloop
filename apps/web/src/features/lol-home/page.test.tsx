import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { LolHome } from "./page";

vi.mock("@tanstack/react-router", () => ({
	Link: ({ to, children, ...props }: { to: string; children: React.ReactNode }) => (
		<a href={to} {...props}>
			{children}
		</a>
	),
}));

beforeAll(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
});

const view = (canSignUp = true) =>
	render(
		<I18nProvider i18n={i18n}>
			<LolHome canSignUp={canSignUp} />
		</I18nProvider>,
	);

describe("lol front page", () => {
	it("has one h1, a skip link and a main landmark", () => {
		view();
		expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
		expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main");
		expect(screen.getByRole("main")).toBeTruthy();
	});

	it("offers sign-up and sign-in, and only sign-in when sign-ups are off", () => {
		view();
		expect(screen.getAllByRole("link", { name: /Create an account|Get started/ }).length).toBeGreaterThan(0);
		expect(screen.getAllByRole("link", { name: "Sign in" }).length).toBeGreaterThan(0);
		document.body.innerHTML = "";
		view(false);
		expect(screen.queryByRole("link", { name: /Create an account|Get started/ })).toBeNull();
		expect(screen.getAllByRole("link", { name: "Sign in" }).length).toBeGreaterThan(0);
	});

	it("makes no pricing, outcome, ATS or job-feed claims and says what it does not do", () => {
		view();
		const text = document.body.textContent ?? "";
		for (const banned of [
			/\bfree\b/i,
			/\$\d/,
			/per month/i,
			/guarantee/i,
			/get hired/i,
			/land (a|your) job/i,
			/beat the ats/i,
			/thousands of jobs/i,
			/trusted by/i,
			/open[- ]source/i,
		])
			expect(text, String(banned)).not.toMatch(banned);
		expect(text).toContain("cannot promise a job, an interview");
		expect(text).toContain("no country is listed as covered");
	});
});
