import type { CareerProfileData } from "@reactive-resume/schema/career";
import { describe, expect, it } from "vite-plus/test";
import { careerProfileDataSchema } from "@reactive-resume/schema/career";
import {
	addToList,
	answeredSteps,
	needsOnboarding,
	parseList,
	parsePay,
	payRangeError,
	resumeStep,
	SETUP_STEPS,
	setupProgress,
} from "./setup";

const empty = (): CareerProfileData => careerProfileDataSchema.parse({});

describe("setup logic", () => {
	it("offers onboarding only to a profile that has never been through it", () => {
		expect(needsOnboarding(undefined)).toBe(false);
		expect(needsOnboarding(empty())).toBe(true);
		const skipped = {
			...empty(),
			onboarding: { status: "skipped" as const, step: 3, updatedAt: "2026-11-19T10:00:00.000Z" },
		};
		expect(needsOnboarding(skipped)).toBe(false);
	});

	it("resumes in-progress setup at the stored step, within range", () => {
		const at = (step: number) => ({
			onboarding: { status: "in-progress" as const, step, updatedAt: "2026-11-19T10:00:00.000Z" },
		});
		expect(resumeStep(at(4))).toBe(4);
		expect(resumeStep(at(10))).toBe(SETUP_STEPS.length - 1);
		expect(resumeStep({})).toBe(0);
	});

	it("parses lists without duplicates, blanks or runaway length", () => {
		expect(parseList("Data analyst, product design\n\nUX; ux ,  ")).toEqual(["Data analyst", "product design", "UX"]);
		expect(parseList(Array.from({ length: 40 }, (_, i) => `r${i}`).join(","), 5)).toHaveLength(5);
		expect(parseList("x".repeat(500))[0]).toHaveLength(120);
		expect(addToList(["A"], "a")).toEqual(["A"]);
	});

	it("accepts only plain pay numbers and treats empty as not given", () => {
		expect(parsePay("")).toBeNull();
		expect(parsePay(" 45,000 ")).toBe(45000);
		expect(parsePay("12.5")).toBe(12.5);
		expect(parsePay("-5")).toBeUndefined();
		expect(parsePay("€40k")).toBeUndefined();
		expect(payRangeError(50, 40)).toBe("order");
		expect(payRangeError(null, 40)).toBeNull();
	});

	it("reports an empty profile as unanswered everywhere, never as 'no'", () => {
		const profile = empty();
		expect(answeredSteps(profile).every((entry) => !entry.answered)).toBe(true);
		expect(setupProgress(profile)).toMatchObject({ done: 0, total: SETUP_STEPS.length - 1 });
	});

	it("counts answers from old and new fields", () => {
		const profile = careerProfileDataSchema.parse({
			targetRoles: ["Analyst"],
			seeking: "internship",
			arrangements: ["remote"],
			workAuthorization: { shared: false, statements: [] },
		});
		const done = answeredSteps(profile)
			.filter((entry) => entry.answered)
			.map((entry) => entry.id);
		expect(done).toEqual(["seeking", "roles", "how", "authorization"]);
	});

	it("rejects an onboarding record with an unknown status or out-of-range step", () => {
		expect(
			careerProfileDataSchema.safeParse({
				onboarding: { status: "done", step: 1, updatedAt: "2026-11-19T10:00:00.000Z" },
			}).success,
		).toBe(false);
		expect(
			careerProfileDataSchema.safeParse({
				onboarding: { status: "completed", step: 11, updatedAt: "2026-11-19T10:00:00.000Z" },
			}).success,
		).toBe(false);
	});

	it("keeps old stored profiles valid and unknown", () => {
		const old = careerProfileDataSchema.parse({
			targetRoles: ["x"],
			locations: ["Lisbon"],
			minBase: { amount: 1, currency: "EUR", period: "year" },
		});
		expect(old.seeking).toBeUndefined();
		expect(old.workAuthorization).toBeUndefined();
		expect(old.unknownsPolicy).toBeUndefined();
	});
});
