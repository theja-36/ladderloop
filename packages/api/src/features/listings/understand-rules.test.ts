import { describe, expect, it } from "vite-plus/test";
import { groundModelQuery, understandWithRules } from "./understand-rules";

describe("reading filters from a sentence", () => {
	it.each([
		[
			"remote data internships in London",
			{ kind: "internship", arrangements: ["remote"], cities: ["London"], roles: ["data"] },
		],
		[
			"part-time nurse in Dublin posted this week",
			{ employmentTypes: ["part-time"], cities: ["Dublin"], postedWithinDays: 7, roles: ["nurse"] },
		],
		[
			"graduate software engineer UK visa sponsorship",
			{ experienceLevel: "recent-graduate", countries: ["GB"], sponsorship: "offers", roles: ["software engineer"] },
		],
		[
			"senior C++ developer in Germany",
			{ experienceLevel: "experienced", countries: ["DE"], roles: ["C++ developer"] },
		],
		["marketing jobs closing soon", { deadlineWithinDays: 14, roles: ["marketing"] }],
		[
			"hybrid or onsite apprenticeship",
			{ arrangements: ["hybrid", "onsite"], employmentTypes: ["apprenticeship"], roles: [] },
		],
	])("%s", (text, expected) => {
		const { roles, ...rest } = expected as Record<string, unknown> & { roles: string[] };
		expect(understandWithRules(text)).toEqual(roles.length ? { ...rest, roles } : rest);
	});

	it("does not turn 'no sponsorship needed' into a request for sponsorship", () => {
		expect(understandWithRules("analyst, no visa sponsorship needed")).toEqual({ roles: ["analyst"] });
	});

	it("sets nothing for a sentence that states nothing", () => {
		expect(understandWithRules("show me some jobs please")).toEqual({});
	});

	it("drops anything a model adds that the sentence does not say", () => {
		const invented = {
			countries: ["GB"],
			cities: ["Berlin"],
			arrangements: ["remote"],
			employmentTypes: ["full-time"],
			sponsorship: "offers",
			postedWithinDays: 1,
			experienceLevel: "student",
			roles: ["astronaut"],
		};
		expect(groundModelQuery(invented, "designer")).toEqual({});
	});

	it("rejects a model reply of the wrong shape", () => {
		expect(() => groundModelQuery({ cities: "London" }, "London")).toThrow();
	});
});
