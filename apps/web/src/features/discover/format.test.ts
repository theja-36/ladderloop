import { beforeAll, describe, expect, it } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { activeFilterCount, cleanQuery, describeQuery, relativeDays, salaryText } from "./format";

describe("discover formatting", () => {
	beforeAll(() => {
		i18n.load("en", {});
		i18n.activate("en");
	});

	it("shows pay exactly as published, never converted", () => {
		expect(salaryText({ min: 30_000, max: 40_000, currency: "GBP", period: "year" })).toContain("£30,000");
		expect(salaryText({ min: 30_000, max: 40_000, currency: "GBP", period: "year" })).toContain("£40,000");
		expect(salaryText({ min: 18, max: 18, currency: "USD", period: "hour" })).toMatch(/^\$18 /);
	});

	it("says nothing when the listing has no figure", () => {
		expect(salaryText(null)).toBeNull();
		expect(salaryText({ min: null, max: null, currency: "EUR", period: "year" })).toBeNull();
	});

	it("never turns a future date into the past", () => {
		const now = new Date("2026-11-19T12:00:00Z");
		expect(relativeDays("2026-11-16T12:00:00Z", now)).toBe("3 days ago");
		expect(relativeDays("2026-11-20T12:00:00Z", now)).toBe("today");
		expect(relativeDays(null, now)).toBeNull();
		expect(relativeDays("not a date", now)).toBeNull();
	});

	it("counts only filters the person set", () => {
		expect(activeFilterCount({})).toBe(0);
		expect(activeFilterCount({ roles: [], q: "", unknowns: "exclude" })).toBe(0);
		expect(
			activeFilterCount({ roles: ["analyst"], arrangements: ["remote"], salaryMin: 20_000, salaryCurrency: "EUR" }),
		).toBe(3);
	});

	it("removes empty values before a query is sent", () => {
		expect(cleanQuery({ q: "", roles: [], kind: "internship" })).toEqual({ kind: "internship" });
	});

	it("describes only the criteria that are set", () => {
		expect(describeQuery({})).toEqual([]);
		expect(describeQuery({ kind: "internship", roles: ["Data analyst"], countries: ["GB"] })).toEqual([
			"Internships",
			"Roles: Data analyst",
			"Countries: United Kingdom",
		]);
	});
});
