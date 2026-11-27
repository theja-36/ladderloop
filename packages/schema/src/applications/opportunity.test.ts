import { describe, expect, it } from "vite-plus/test";
import {
	deadlineSchema,
	intakeSchema,
	likelyDuplicates,
	newIntake,
	salaryDetailSchema,
	suggestKind,
} from "./opportunity";

describe("salaryDetailSchema", () => {
	it("keeps unknown pay unknown", () => {
		expect(salaryDetailSchema.parse({})).toEqual({ min: null, max: null, currency: null, period: null });
	});

	it("requires a currency and a period with any amount, and never assumes them", () => {
		expect(salaryDetailSchema.safeParse({ min: 50000 }).success).toBe(false);
		expect(salaryDetailSchema.safeParse({ min: 50000, currency: "EUR" }).success).toBe(false);
		expect(salaryDetailSchema.safeParse({ min: 50000, period: "year" }).success).toBe(false);
		expect(salaryDetailSchema.parse({ min: 50000, max: 60000, currency: "EUR", period: "year" })).toMatchObject({
			currency: "EUR",
			period: "year",
		});
	});

	it("rejects a currency or period with no amount, a reversed range and unknown currencies", () => {
		expect(salaryDetailSchema.safeParse({ currency: "EUR", period: "year" }).success).toBe(false);
		expect(salaryDetailSchema.safeParse({ min: 9, max: 3, currency: "USD", period: "hour" }).success).toBe(false);
		expect(salaryDetailSchema.safeParse({ min: 1, currency: "ZZZ", period: "hour" }).success).toBe(false);
		expect(salaryDetailSchema.safeParse({ min: 1, currency: "eur", period: "hour" }).success).toBe(false);
		expect(salaryDetailSchema.safeParse({ min: -1, currency: "EUR", period: "hour" }).success).toBe(false);
	});

	it("keeps hourly and yearly pay distinct", () => {
		const hourly = salaryDetailSchema.parse({ min: 30, currency: "GBP", period: "hour" });
		expect(hourly.period).toBe("hour");
	});
});

describe("deadlineSchema", () => {
	it("accepts real calendar dates only", () => {
		expect(deadlineSchema.safeParse("2027-03-15").success).toBe(true);
		expect(deadlineSchema.safeParse("2027-02-30").success).toBe(false);
		expect(deadlineSchema.safeParse("15/03/2027").success).toBe(false);
		expect(deadlineSchema.safeParse("2027-03-15T10:00:00Z").success).toBe(false);
	});
});

describe("newIntake", () => {
	const at = new Date("2026-11-18T10:00:00Z");

	it("keeps the pasted text and says a saved link was not fetched", () => {
		const intake = newIntake({ description: "  We are hiring.  ", sourceUrl: "https://example.com/jobs/1", at });
		expect(intake).toMatchObject({
			method: "pasted",
			sourceId: "manual",
			originalText: "  We are hiring.  ",
			urlStatus: "saved-not-fetched",
			capturedAt: "2026-11-18T10:00:00.000Z",
		});
		expect(intakeSchema.safeParse(intake).success).toBe(true);
	});

	it("records typed entry with no description or link", () => {
		expect(newIntake({ description: "   ", sourceUrl: null, at })).toMatchObject({
			method: "typed",
			originalText: null,
			urlStatus: "none",
		});
	});

	it("flags text cut at the stored limit", () => {
		const intake = newIntake({ description: "x".repeat(20_001), sourceUrl: undefined, at });
		expect(intake.originalText).toHaveLength(20_000);
		expect(intake.originalTruncated).toBe(true);
	});
});

describe("suggestKind", () => {
	it("suggests internship from common words in several languages and otherwise stays silent", () => {
		expect(suggestKind("Summer Internship 2027")).toBe("internship");
		expect(suggestKind("Werkstudent (m/w/d)")).toBe("internship");
		expect(suggestKind("Praktikum im Marketing")).toBe("internship");
		expect(suggestKind("Senior Backend Engineer")).toBeNull();
		expect(suggestKind("International sales lead")).toBeNull();
	});
});

describe("likelyDuplicates", () => {
	const existing = [
		{
			id: "a",
			company: "Acme Inc.",
			role: "Data Analyst",
			targetCountry: "DE",
			canonicalUrl: "https://acme.test/jobs/1",
		},
		{ id: "b", company: "Acme", role: "Senior Data Analyst", targetCountry: "DE" },
		{ id: "c", company: "Other Co", role: "Data Analyst", targetCountry: "DE" },
		{ id: "d", company: "Acme", role: "Data Analyst", targetCountry: "FR" },
	];

	it("flags the same link first", () => {
		const [first] = likelyDuplicates(
			{ company: "Whatever", role: "Anything", canonicalUrl: "https://acme.test/jobs/1" },
			existing,
		);
		expect(first).toMatchObject({ id: "a", reason: "same-link" });
	});

	it("flags the same company and role, ignoring case, accents and company suffixes", () => {
		const matches = likelyDuplicates({ company: "ACME", role: "data  analyst", targetCountry: "DE" }, existing);
		expect(matches.map((m) => [m.id, m.reason])).toEqual([
			["a", "same-company-and-role"],
			["b", "similar-role-same-company"],
		]);
	});

	it("does not flag another company, nor the same role in a different country", () => {
		const ids = likelyDuplicates({ company: "Acme", role: "Data Analyst", targetCountry: "DE" }, existing).map(
			(m) => m.id,
		);
		expect(ids).not.toContain("c");
		expect(ids).not.toContain("d");
	});

	it("treats an unknown country as compatible rather than a reason to hide a match", () => {
		const ids = likelyDuplicates({ company: "Acme", role: "Data Analyst" }, existing).map((m) => m.id);
		expect(ids).toContain("d");
	});

	it("returns nothing for an empty company", () => {
		expect(likelyDuplicates({ company: "", role: "Data Analyst" }, existing)).toEqual([]);
	});
});
