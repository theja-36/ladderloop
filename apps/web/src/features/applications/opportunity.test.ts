import { describe, expect, it } from "vite-plus/test";
import { emptyOpportunityForm, formatPay, opportunityFormFrom, opportunityPayload, parseAmount } from "./opportunity";

describe("parseAmount", () => {
	it("reads plain and grouped amounts and nothing ambiguous", () => {
		expect(parseAmount("")).toBeNull();
		expect(parseAmount("50000")).toBe(50000);
		expect(parseAmount("50,000")).toBe(50000);
		expect(parseAmount("1 250.5")).toBe(1250.5);
		expect(parseAmount("1,5")).toBe("invalid");
		expect(parseAmount("-3")).toBe("invalid");
		expect(parseAmount("abc")).toBe("invalid");
	});
});

describe("opportunityPayload", () => {
	it("leaves everything unknown when nothing was entered", () => {
		const result = opportunityPayload(emptyOpportunityForm());
		expect(result).toEqual({
			ok: true,
			value: {
				opportunityKind: "job",
				targetCountry: null,
				workArrangement: null,
				employmentType: null,
				deadline: null,
				salaryDetail: null,
			},
		});
	});

	it("keeps an internship distinct and carries the chosen details", () => {
		const result = opportunityPayload({
			...emptyOpportunityForm(),
			kind: "internship",
			country: "DE",
			arrangement: "hybrid",
			deadline: "2027-03-01",
			payMin: "1,200",
			payCurrency: "EUR",
			payPeriod: "month",
		});
		expect(result).toMatchObject({
			ok: true,
			value: {
				opportunityKind: "internship",
				targetCountry: "DE",
				workArrangement: "hybrid",
				deadline: "2027-03-01",
				salaryDetail: { min: 1200, max: null, currency: "EUR", period: "month" },
			},
		});
	});

	it("does not assume a currency or period for an amount", () => {
		expect(opportunityPayload({ ...emptyOpportunityForm(), payMin: "50000" })).toEqual({
			ok: false,
			issues: ["currency", "period"],
		});
	});

	it("flags a currency or period with no amount, a reversed range and a bad date", () => {
		expect(opportunityPayload({ ...emptyOpportunityForm(), payCurrency: "EUR" })).toEqual({
			ok: false,
			issues: ["min"],
		});
		expect(
			opportunityPayload({
				...emptyOpportunityForm(),
				payMin: "9",
				payMax: "3",
				payCurrency: "USD",
				payPeriod: "hour",
			}),
		).toEqual({ ok: false, issues: ["range"] });
		expect(opportunityPayload({ ...emptyOpportunityForm(), deadline: "2027-02-30" })).toEqual({
			ok: false,
			issues: ["deadline"],
		});
		expect(opportunityPayload({ ...emptyOpportunityForm(), payMin: "x1" })).toEqual({ ok: false, issues: ["min"] });
	});
});

describe("opportunityFormFrom and formatPay", () => {
	it("round-trips saved values and shows unknown as empty", () => {
		const form = opportunityFormFrom({
			opportunityKind: "internship",
			targetCountry: null,
			workArrangement: null,
			employmentType: null,
			deadline: null,
			salaryDetail: { min: 30, max: null, currency: "GBP", period: "hour" },
		});
		expect(form).toMatchObject({
			kind: "internship",
			country: "",
			payMin: "30",
			payMax: "",
			payCurrency: "GBP",
			payPeriod: "hour",
		});
		expect(opportunityPayload(form)).toMatchObject({ ok: true, value: { salaryDetail: { min: 30, currency: "GBP" } } });
	});

	it("states pay in its own currency and period", () => {
		expect(formatPay({ min: 50000, max: 60000, currency: "EUR", period: "year" }, "en-US")).toContain("/ year");
		expect(formatPay({ min: 30, max: null, currency: "GBP", period: "hour" }, "en-GB")).toBe("£30 / hour");
		expect(formatPay(null, "en-US")).toBeNull();
	});
});
