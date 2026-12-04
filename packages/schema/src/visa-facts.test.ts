import { describe, expect, it } from "vite-plus/test";
import { comparePay, VISA_FACTS, visaFactSchema, visaFactsFor } from "./visa-facts";

describe("visa facts", () => {
	it("cites an official page and a check date for every fact, and never claims eligibility", () => {
		for (const fact of VISA_FACTS) {
			expect(visaFactSchema.parse(fact)).toEqual(fact);
			expect(fact.sourceUrl).toMatch(/^https:\/\/(www\.gov\.uk|ind\.nl|enterprise\.gov\.ie)\//);
			expect(fact.summary).not.toMatch(/you are eligible|you qualify|you will get/i);
		}
		expect(new Set(VISA_FACTS.map((fact) => fact.id)).size).toBe(VISA_FACTS.length);
		expect(visaFactsFor("GB").map((fact) => fact.route)).toContain("Graduate visa");
		expect(visaFactsFor("DE")).toEqual([]);
	});

	it("compares pay only in the same currency and period", () => {
		const fact = visaFactsFor("GB").find((entry) => entry.id === "gb-skilled-worker-general")?.amount ?? null;
		expect(comparePay({ min: 45_000, max: 50_000, currency: "GBP", period: "year" }, fact)).toBe("above");
		expect(comparePay({ min: 30_000, max: 35_000, currency: "GBP", period: "year" }, fact)).toBe("below");
		expect(comparePay({ min: 38_000, max: 44_000, currency: "GBP", period: "year" }, fact)).toBe("spans");
		expect(comparePay({ min: 4_000, max: 4_000, currency: "GBP", period: "month" }, fact)).toBeNull();
		expect(comparePay({ min: 50_000, max: 50_000, currency: "EUR", period: "year" }, fact)).toBeNull();
		expect(comparePay(null, fact)).toBeNull();
	});
});
