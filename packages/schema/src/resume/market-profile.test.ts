import { describe, expect, it } from "vite-plus/test";
import { MARKETS } from "../markets";
import { MARKET_RESUME_PROFILES, marketResumeProfileFor, marketResumeProfileSchema, RULE_KEYS } from "./market-profile";

const REQUIRED = [
	"US",
	"CA",
	"GB",
	"IE",
	"DE",
	"FR",
	"NL",
	"ES",
	"IT",
	"SE",
	"CH",
	"IN",
	"AE",
	"SG",
	"AU",
	"NZ",
	"JP",
	"AT",
	"BE",
	"DK",
	"FI",
	"LU",
	"NO",
	"PL",
	"PT",
];

describe("market resume profiles", () => {
	it("covers every required country once, and every MARKETS entry", () => {
		const countries = MARKET_RESUME_PROFILES.map((profile) => profile.country);
		expect(countries.toSorted()).toEqual(REQUIRED.toSorted());
		expect(new Set(countries).size).toBe(countries.length);
		for (const market of MARKETS) expect(marketResumeProfileFor(market.country)).toBeDefined();
	});

	it("parses, marks conventions as unreviewed, and has a source note for every rule", () => {
		for (const profile of MARKET_RESUME_PROFILES) {
			expect(marketResumeProfileSchema.parse(profile)).toEqual(profile);
			expect(profile.convention).toBe(true);
			expect(profile.review.status).toBe("unreviewed");
			for (const key of RULE_KEYS) expect(profile.basis[key].length).toBeGreaterThan(9);
		}
	});

	it("uses the paper size and photo stance the plan names", () => {
		for (const country of ["US", "CA"]) expect(marketResumeProfileFor(country)?.paper).toBe("letter");
		for (const country of REQUIRED.filter((code) => !["US", "CA"].includes(code)))
			expect(marketResumeProfileFor(country)?.paper).toBe("a4");
		for (const country of ["US", "CA", "GB", "IE", "AU"])
			expect(marketResumeProfileFor(country)?.photo).toBe("discouraged");
		for (const country of ["DE", "FR", "ES", "IT", "CH", "IN", "AE"])
			expect(marketResumeProfileFor(country)?.photo).toBe("common");
	});

	it("always discourages identity numbers and never lists the same title twice as preferred and accepted", () => {
		for (const profile of MARKET_RESUME_PROFILES) {
			expect(profile.personalDetails.nationalId).toBe("discouraged");
			for (const rule of Object.values(profile.sections.titles)) expect(rule.accepted).not.toContain(rule.preferred);
		}
	});

	it("has no profile for other countries", () => {
		expect(marketResumeProfileFor("BR")).toBeUndefined();
		expect(marketResumeProfileFor(null)).toBeUndefined();
	});
});
