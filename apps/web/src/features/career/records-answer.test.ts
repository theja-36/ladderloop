import type { RecordedApplication } from "./records-answer";
import { describe, expect, it } from "vite-plus/test";
import { datesAhead, quietApplications, readQuestion } from "./records-answer";

const now = new Date("2026-11-27T09:00:00Z");
const application = (patch: Partial<RecordedApplication> & { company: string }): RecordedApplication => ({
	id: patch.company,
	role: "Analyst",
	status: "applied",
	activity: [],
	followUpAt: null,
	followUpNote: null,
	deadline: null,
	...patch,
});
const stage = (at: string) => ({ id: at, type: "stage" as const, stage: "applied" as const, at: new Date(at) });

describe("questions about the person's own records", () => {
	const all = [application({ company: "Northwind" }), application({ company: "C+ Labs" })];

	it("matches a named employer as a whole word, otherwise a topic, otherwise says it doesn't know", () => {
		expect(readQuestion("What's happening with northwind?", all)).toMatchObject({
			topic: "company",
			applications: [{ company: "Northwind" }],
		});
		expect(readQuestion("Anything on c+ labs", all).applications).toHaveLength(1);
		expect(readQuestion("Northwinds are cold", all).topic).toBe("unknown");
		expect(readQuestion("When is my interview?", all).topic).toBe("dates");
		expect(readQuestion("Who haven't I heard from?", all).topic).toBe("waiting");
		expect(readQuestion("What skills am I missing?", all).topic).toBe("gaps");
		expect(readQuestion("How many have I sent? status", all).topic).toBe("pipeline");
		expect(readQuestion("Write me a poem", all).topic).toBe("unknown");
	});

	it("lists closing dates only for jobs not yet applied to", () => {
		const dates = datesAhead(
			[
				application({ company: "A", status: "saved", deadline: "2026-12-01" }),
				application({ company: "B", status: "saved", deadline: "2026-11-01" }),
				application({ company: "C", deadline: "2026-12-02" }),
			],
			now,
			"UTC",
		);
		expect(dates.map((entry) => [entry.application.company, entry.kind])).toEqual([["A", "deadline"]]);
	});

	it("calls an application quiet only after two weeks with nothing recorded", () => {
		const quiet = quietApplications(
			[
				application({ company: "Old", activity: [stage("2026-11-01T00:00:00Z")] }),
				application({ company: "New", activity: [stage("2026-11-20T00:00:00Z")] }),
				application({ company: "Closed", status: "closed", activity: [stage("2026-01-01T00:00:00Z")] }),
				application({ company: "Unknown" }),
			],
			now,
		);
		expect(quiet.map((entry) => entry.application.company)).toEqual(["Old"]);
	});
});
