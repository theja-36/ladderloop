import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vite-plus/test";
// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { VERIFIED_JOB_SOURCES } from "@reactive-resume/schema/markets";
import { CoverageNote } from "./coverage-note";

beforeAll(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
});

const view = (countries: string[]) =>
	render(
		<I18nProvider i18n={i18n}>
			<CoverageNote countries={countries} />
		</I18nProvider>,
	);

describe("CoverageNote", () => {
	it("says no job feed is connected for the chosen countries, and that pasting a job still works", () => {
		view(["DE", "GB"]);
		const note = screen.getByTestId("coverage-note");
		expect(note.textContent).toContain("Germany and United Kingdom");
		expect(note.textContent).toContain("No job feed is connected");
		expect(note.textContent).toContain("Paste or type a job");
	});

	it("shows nothing when no country is chosen", () => {
		view([]);
		expect(screen.queryByTestId("coverage-note")).toBeNull();
	});

	it("is honest for every country while no source is verified", () => {
		expect(VERIFIED_JOB_SOURCES).toEqual([]);
		view(["US", "IN", "AU"]);
		expect(screen.getByTestId("coverage-note").textContent).toContain("India");
	});
});
