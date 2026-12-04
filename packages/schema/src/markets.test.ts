import { describe, expect, it } from "vite-plus/test";
import { countryCodeSchema } from "@reactive-resume/utils/region";
import { hasVerifiedJobCoverage, marketFor, MARKETS, marketSchema, VERIFIED_JOB_SOURCES } from "./markets";

describe("markets", () => {
	it("prepares the planned countries, each on its own", () => {
		expect(MARKETS.map((entry) => entry.country).toSorted()).toEqual(
			["AE", "AU", "CA", "CH", "DE", "ES", "FR", "GB", "IE", "IN", "IT", "JP", "NL", "NZ", "SE", "SG", "US"].toSorted(),
		);
		expect(new Set(MARKETS.map((entry) => entry.country)).size).toBe(MARKETS.length);
		for (const entry of MARKETS) expect(marketSchema.parse(entry)).toEqual(entry);
	});

	it("never treats Europe as one country", () => {
		for (const code of ["EU", "EUR", "EUROPE"]) expect(countryCodeSchema.safeParse(code).success).toBe(false);
		expect(marketFor("EU")).toBeUndefined();
	});

	// No country may look covered by a job source that hasn't been verified (docs/region-support.md).
	it("lists only verified job sources, and none is verified yet", () => {
		expect(VERIFIED_JOB_SOURCES).toEqual([]);
		for (const entry of MARKETS) {
			for (const source of entry.jobSources) expect(VERIFIED_JOB_SOURCES).toContain(source);
			expect(hasVerifiedJobCoverage(entry.country)).toBe(false);
		}
	});

	it("keeps formatting separate from the interface language and states salary defaults explicitly", () => {
		expect(marketFor("IN")).toMatchObject({ formattingLocale: "en-IN", salaryCurrency: "INR", salaryPeriod: "year" });
		expect(marketFor("GB")).toMatchObject({ documentTerm: "cv", salaryCurrency: "GBP" });
		expect(marketFor("NL")?.salaryPeriod).toBe("month");
	});

	it("has no market for other countries, which is not an error", () => {
		expect(marketFor("BR")).toBeUndefined();
		expect(marketFor(null)).toBeUndefined();
		expect(hasVerifiedJobCoverage("BR")).toBe(false);
	});
});
