import { describe, expect, it } from "vite-plus/test";
import { inQuietHours, kindOf, meetsStrength, settingsAllow, strengthOf } from "./rules";

const check = (id: string) => ({ id, result: "match", evidence: "x" }) as never;
const settings = {
	kinds: ["full-time", "part-time", "internship", "contract"] as const,
	countries: [] as string[],
	onlySponsorRegister: false,
	excludedEmployers: [] as { norm: string; label: string }[],
	minStrength: "any" as const,
};
const listing = {
	kind: "job" as const,
	employmentType: "full-time" as const,
	country: "GB",
	company: "Fictional Library Ltd",
	sponsorRegisters: [],
};

describe("autopilot strength", () => {
	it("is strong with nothing unmet, four met and at most one unknown", () => {
		const met = [check("a"), check("b"), check("c"), check("d")];
		expect(strengthOf({ reasons: met, gaps: [], unknowns: [check("u")] })).toBe("strong");
		expect(strengthOf({ reasons: met, gaps: [], unknowns: [check("u"), check("v")] })).toBe("good");
	});
	it("is good with one met and nothing unmet, otherwise any", () => {
		expect(strengthOf({ reasons: [check("a")], gaps: [], unknowns: [] })).toBe("good");
		expect(strengthOf({ reasons: [], gaps: [], unknowns: [] })).toBe("any");
		expect(
			strengthOf({ reasons: [check("a"), check("b"), check("c"), check("d")], gaps: [check("g")], unknowns: [] }),
		).toBe("any");
	});
	it("orders strengths", () => {
		expect(meetsStrength("strong", "good")).toBe(true);
		expect(meetsStrength("any", "good")).toBe(false);
	});
});

describe("autopilot quiet hours", () => {
	const quiet = { enabled: true, start: "22:00", end: "07:00", timezone: "Europe/London" };
	it("handles a window that crosses midnight, in the person's timezone", () => {
		expect(inQuietHours(quiet, new Date("2026-12-04T23:30:00Z"))).toBe(true);
		expect(inQuietHours(quiet, new Date("2026-12-04T06:59:00Z"))).toBe(true);
		expect(inQuietHours(quiet, new Date("2026-12-04T07:00:00Z"))).toBe(false);
		expect(inQuietHours(quiet, new Date("2026-12-04T15:00:00Z"))).toBe(false);
		// 22:30 in New York is 03:30 the next day in London: quiet there only in the New York window.
		expect(inQuietHours({ ...quiet, timezone: "America/New_York" }, new Date("2026-12-04T15:00:00Z"))).toBe(false);
		expect(inQuietHours({ ...quiet, timezone: "America/New_York" }, new Date("2026-12-05T03:30:00Z"))).toBe(true);
	});
	it("handles a same-day window, an equal start and end, and off", () => {
		expect(inQuietHours({ ...quiet, start: "12:00", end: "14:00" }, new Date("2026-12-04T13:00:00Z"))).toBe(true);
		expect(inQuietHours({ ...quiet, start: "12:00", end: "14:00" }, new Date("2026-12-04T14:00:00Z"))).toBe(false);
		expect(inQuietHours({ ...quiet, start: "08:00", end: "08:00" }, new Date("2026-12-04T08:00:00Z"))).toBe(false);
		expect(inQuietHours({ ...quiet, enabled: false }, new Date("2026-12-04T23:30:00Z"))).toBe(false);
	});
});

describe("autopilot settings checks", () => {
	it("reads kind from the listing and never assumes one it does not state", () => {
		expect(kindOf({ kind: "internship", employmentType: null })).toBe("internship");
		expect(kindOf({ kind: "job", employmentType: "part-time" })).toBe("part-time");
		expect(kindOf({ kind: "job", employmentType: "temporary" })).toBeNull();
		expect(kindOf({ kind: "job", employmentType: null })).toBeNull();
	});
	it("allows everything under the defaults", () => {
		expect(settingsAllow(settings as never, listing as never, "any")).toBeNull();
	});
	it("applies kinds, leaving out a listing that does not say its kind", () => {
		const onlyInternships = { ...settings, kinds: ["internship"] } as never;
		expect(settingsAllow(onlyInternships, listing as never, "good")).toBe("kind-not-wanted");
		expect(settingsAllow(onlyInternships, { ...listing, employmentType: null } as never, "good")).toBe("kind-unknown");
		expect(settingsAllow(onlyInternships, { ...listing, kind: "internship" } as never, "good")).toBeNull();
	});
	it("applies countries, and a listing without a country is not assumed to be in one", () => {
		const gb = { ...settings, countries: ["GB"] } as never;
		expect(settingsAllow(gb, { ...listing, country: "DE" } as never, "good")).toBe("country-not-wanted");
		expect(settingsAllow(gb, { ...listing, country: null } as never, "good")).toBe("country-not-wanted");
		expect(settingsAllow(gb, listing as never, "good")).toBeNull();
	});
	it("requires an exact register match when asked, never a spacing-only one", () => {
		const only = { ...settings, onlySponsorRegister: true } as never;
		expect(settingsAllow(only, listing as never, "good")).toBe("not-on-sponsor-register");
		expect(settingsAllow(only, { ...listing, sponsorRegisters: [{ match: "possible" }] } as never, "good")).toBe(
			"not-on-sponsor-register",
		);
		expect(settingsAllow(only, { ...listing, sponsorRegisters: [{ match: "exact" }] } as never, "good")).toBeNull();
	});
	it("applies excluded employers by normalised name and the minimum strength", () => {
		const excluded = {
			...settings,
			excludedEmployers: [{ norm: "fictional library", label: "Fictional Library" }],
		} as never;
		expect(settingsAllow(excluded, listing as never, "strong")).toBe("excluded-employer");
		expect(settingsAllow({ ...settings, minStrength: "good" } as never, listing as never, "any")).toBe("too-weak");
	});
});
