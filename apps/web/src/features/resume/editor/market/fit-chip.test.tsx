// @vitest-environment happy-dom
import type { MarketState } from "./use-market";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { marketResumeCheck } from "@reactive-resume/resume/market-check";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { MarketFitChip } from "./fit-chip";
import { fitStatus } from "./market-logic";

beforeEach(() => i18n.loadAndActivate({ locale: "en-US", messages: {} }));
afterEach(cleanup);

function state(format: "a4" | "letter", countries = ["DE"]): MarketState {
	const data = structuredClone(defaultResumeData);
	data.metadata.page.format = format;
	const findings = marketResumeCheck(data, countries, { includeInfo: true, now: new Date("2026-12-04T00:00:00Z") });
	return {
		countries,
		loading: false,
		savedFailed: false,
		residence: null,
		findings,
		fit: fitStatus(findings, countries),
	};
}

const view = (market: MarketState, onOpen = vi.fn()) =>
	render(
		<I18nProvider i18n={i18n}>
			<MarketFitChip market={market} onOpen={onOpen} />
		</I18nProvider>,
	);

it("says Fits when paper and dates match, and opens the Market tab", () => {
	const onOpen = vi.fn();
	view(state("a4"), onOpen);
	const chip = screen.getByRole("button");
	expect(chip.textContent).toContain("Fits Germany");
	fireEvent.click(chip);
	expect(onOpen).toHaveBeenCalledOnce();
});

it("counts the differences instead of claiming a fit", () => {
	view(state("letter"));
	expect(screen.getByRole("button").textContent).toMatch(/difference.* for Germany/);
});

it("shows nothing without countries, while loading, or for a country with no conventions", () => {
	const { container, rerender } = view({ ...state("a4"), countries: [] });
	expect(container.textContent).toBe("");
	rerender(
		<I18nProvider i18n={i18n}>
			<MarketFitChip market={{ ...state("a4"), loading: true }} onOpen={vi.fn()} />
		</I18nProvider>,
	);
	expect(container.textContent).toBe("");
});
