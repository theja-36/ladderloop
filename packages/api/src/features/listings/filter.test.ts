import type { EvaluationContext, ListingFacts } from "./filter";
import type { ListingQuery } from "@reactive-resume/schema/listings";
import { describe, expect, it } from "vite-plus/test";
import { careerProfileDataSchema } from "@reactive-resume/schema/career";
import { explainMatch, profileToQuery } from "./explain";
import { evaluate, levelSignal, verdict } from "./filter";

const now = new Date("2026-11-19T12:00:00Z");
const context: EvaluationContext = { now, register: "no-register" };

const listing = (overrides: Partial<ListingFacts> = {}): ListingFacts => ({
	sourceId: "s1",
	title: "Data Analyst",
	company: "Quillfield Labs",
	kind: "job",
	country: "GB",
	city: "London",
	locations: ["London, UK"],
	arrangement: "hybrid",
	employmentType: "full-time",
	team: "Insights",
	description: "Analyse product data with SQL and Python. Visa sponsorship is available.",
	skills: ["SQL", "Python"],
	salary: { min: 40000, max: 50000, currency: "GBP", period: "year" },
	postedAt: new Date("2026-11-15T00:00:00Z"),
	deadline: "2026-12-15",
	internship: null,
	sponsorship: [{ state: "offers", quote: "Visa sponsorship is available.", field: "posting-text" }],
	firstSeenAt: new Date("2026-11-16T00:00:00Z"),
	...overrides,
});

const result = (query: ListingQuery, facts = listing(), ctx = context) =>
	Object.fromEntries(evaluate(facts, query, ctx).map((entry) => [entry.id, entry.result]));

describe("unknown is not no", () => {
	it("returns unknown, not mismatch, for each thing a listing does not say", () => {
		const bare = listing({
			country: null,
			city: null,
			arrangement: null,
			employmentType: null,
			team: null,
			salary: null,
			postedAt: null,
			deadline: null,
			sponsorship: [],
			skills: [],
			description: "",
		});
		const checks = result(
			{
				countries: ["GB"],
				cities: ["London"],
				arrangements: ["remote"],
				employmentTypes: ["full-time"],
				team: "Insights",
				salaryMin: 1,
				salaryCurrency: "GBP",
				salaryPeriod: "year",
				sponsorship: "offers",
				postedWithinDays: 7,
				deadlineWithinDays: 30,
				skills: ["SQL"],
			},
			bare,
		);
		expect(Object.values(checks).every((value) => value === "unknown")).toBe(true);
		expect(Object.keys(checks)).toEqual(
			expect.arrayContaining([
				"country",
				"city",
				"arrangement",
				"employment-type",
				"team",
				"salary",
				"sponsorship",
				"posted",
				"deadline",
				"skills",
			]),
		);
	});

	it("keeps unknowns under include and drops them under exclude; a mismatch always drops", () => {
		const checks = evaluate(
			listing({ salary: null }),
			{ salaryMin: 1, salaryCurrency: "GBP", salaryPeriod: "year" },
			context,
		);
		expect(verdict(checks, "include").passes).toBe(true);
		expect(verdict(checks, "exclude").passes).toBe(false);
		const mismatched = evaluate(listing(), { arrangements: ["remote"] }, context);
		expect(verdict(mismatched, "include").passes).toBe(false);
	});
});

describe("filters", () => {
	it("matches roles in the title first, then the description, and otherwise mismatches", () => {
		expect(evaluate(listing(), { roles: ["data analyst"] }, context)[0]).toMatchObject({
			id: "roles",
			result: "match",
		});
		expect(evaluate(listing({ title: "Insights Associate" }), { roles: ["Python"] }, context)[0]?.evidence).toContain(
			"description, not the title",
		);
		expect(result({ roles: ["nurse"] })).toEqual({ roles: "mismatch" });
	});
	it("handles plural and punctuation in role words", () => {
		expect(result({ roles: ["data analysts"] })).toEqual({ roles: "match" });
	});
	it("compares pay only in the same currency and period and never converts", () => {
		expect(result({ salaryMin: 45000, salaryCurrency: "GBP", salaryPeriod: "year" })).toEqual({ salary: "match" });
		expect(result({ salaryMin: 60000, salaryCurrency: "GBP", salaryPeriod: "year" })).toEqual({ salary: "mismatch" });
		const other = evaluate(listing(), { salaryMin: 45000, salaryCurrency: "USD", salaryPeriod: "year" }, context)[0];
		expect(other?.result).toBe("unknown");
		expect(other?.evidence).toContain("does not convert");
		expect(result({ salaryMin: 45000, salaryCurrency: "GBP", salaryPeriod: "month" })).toEqual({ salary: "unknown" });
	});
	it("treats a lower-bound-only listing as open above", () => {
		const open = listing({ salary: { min: 50000, max: null, currency: "GBP", period: "year" } });
		expect(result({ salaryMin: 90000, salaryCurrency: "GBP", salaryPeriod: "year" }, open)).toEqual({
			salary: "match",
		});
		expect(result({ salaryMax: 30000, salaryCurrency: "GBP", salaryPeriod: "year" }, open)).toEqual({
			salary: "mismatch",
		});
	});
	it("measures radius only for cities on the table", () => {
		expect(result({ cities: ["Cambridge"], radiusKm: 100 }, listing({ city: "London" }))).toEqual({ city: "match" });
		expect(result({ cities: ["Cambridge"], radiusKm: 10 }, listing({ city: "London" }))).toEqual({ city: "mismatch" });
		expect(result({ cities: ["Cambridge"], radiusKm: 100 }, listing({ city: "Smallville" }))).toEqual({
			city: "unknown",
		});
		expect(result({ cities: ["London"] }, listing({ city: "london" }))).toEqual({ city: "match" });
	});
	it("separates the four sponsorship states", () => {
		const denies = listing({ sponsorship: [{ state: "denies", quote: "No sponsorship.", field: "posting-text" }] });
		expect(result({ sponsorship: "offers" })).toEqual({ sponsorship: "match" });
		expect(result({ sponsorship: "offers" }, denies)).toEqual({ sponsorship: "mismatch" });
		expect(result({ sponsorship: "not-denied" }, denies)).toEqual({ sponsorship: "mismatch" });
		expect(result({ sponsorship: "not-denied" }, listing({ sponsorship: [] }))).toEqual({ sponsorship: "unknown" });
		expect(result({ sponsorship: "registered" }, listing(), { now, register: "registered" })).toEqual({
			sponsorship: "match",
		});
		expect(result({ sponsorship: "registered" }, listing(), { now, register: "not-listed" })).toEqual({
			sponsorship: "mismatch",
		});
		expect(result({ sponsorship: "registered" })).toEqual({ sponsorship: "unknown" });
	});
	it("applies deadlines and posting age", () => {
		expect(result({ postedWithinDays: 7 })).toEqual({ posted: "match" });
		expect(result({ postedWithinDays: 2 })).toEqual({ posted: "mismatch" });
		expect(result({ deadlineWithinDays: 30 })).toEqual({ deadline: "match" });
		expect(result({ deadlineWithinDays: 5 })).toEqual({ deadline: "mismatch" });
		expect(result({ deadlineWithinDays: 30 }, listing({ deadline: "2026-11-01" }))).toEqual({ deadline: "mismatch" });
	});
	it("handles internship length and start", () => {
		const internship = listing({ kind: "internship", internship: { durationWeeks: 12, startDate: "2027-06-01" } });
		expect(result({ internshipMinWeeks: 8, internshipMaxWeeks: 16 }, internship)).toEqual({
			"internship-length": "match",
		});
		expect(result({ internshipMinWeeks: 20 }, internship)).toEqual({ "internship-length": "mismatch" });
		expect(result({ internshipStartAfter: "2027-05-01", internshipStartBefore: "2027-07-01" }, internship)).toEqual({
			"internship-start": "match",
		});
		expect(result({ internshipMinWeeks: 8 }, listing())).toEqual({ "internship-length": "mismatch" });
		expect(result({ internshipMinWeeks: 8 }, listing({ kind: "internship", internship: null }))).toEqual({
			"internship-length": "unknown",
		});
	});
	it("always applies the user's own exclusions", () => {
		expect(result({ excludeCompanies: ["quillfield"] })).toEqual({ "excluded-company": "mismatch" });
		expect(result({ excludeKeywords: ["python"] })).toEqual({ "excluded-keyword": "mismatch" });
		expect(evaluate(listing(), { excludeCompanies: ["Other"] }, context)).toEqual([]);
	});
	it("reads level only from clear title words", () => {
		expect(levelSignal("Senior Data Analyst")).toBe("senior");
		expect(levelSignal("Data Analyst Intern")).toBe("entry");
		expect(levelSignal("Data Analyst")).toBeNull();
		expect(result({ experienceLevel: "student" }, listing({ title: "Marketing Intern" }))).toEqual({
			experience: "match",
		});
		expect(result({ experienceLevel: "student" }, listing({ title: "Principal Engineer" }))).toEqual({
			experience: "mismatch",
		});
		expect(result({ experienceLevel: "student" })).toEqual({ experience: "unknown" });
	});
	it("produces no check for a filter that is not set", () => {
		expect(evaluate(listing(), {}, context)).toEqual([]);
	});
});

describe("explanations", () => {
	const profile = careerProfileDataSchema.parse({
		targetRoles: ["data analyst"],
		seeking: "job",
		searchRegions: ["GB"],
		arrangements: ["remote"],
		minBase: { amount: 45000, currency: "GBP", period: "year" },
		sponsorshipNeed: "yes",
	});

	it("builds a query only from what the profile says", () => {
		expect(profileToQuery(careerProfileDataSchema.parse({}))).toEqual({});
		expect(profileToQuery(profile)).toMatchObject({
			roles: ["data analyst"],
			kind: "job",
			countries: ["GB"],
			arrangements: ["remote"],
			salaryMin: 45000,
			salaryCurrency: "GBP",
			sponsorship: "not-denied",
		});
	});

	it("names reasons, gaps and unknowns with evidence, and no number", () => {
		const explanation = explainMatch(profileToQuery(profile), listing({ salary: null }), context, ["SQL"]);
		expect(explanation.reasons.map((entry) => entry.id)).toEqual(
			expect.arrayContaining(["roles", "country", "kind", "sponsorship"]),
		);
		expect(explanation.gaps.map((entry) => entry.id)).toEqual(["arrangement"]);
		expect(explanation.unknowns.map((entry) => entry.id)).toEqual(["salary"]);
		expect(explanation.skillsToConfirm).toEqual(["Python"]);
		expect(JSON.stringify(explanation)).not.toMatch(/score/i);
	});
});
