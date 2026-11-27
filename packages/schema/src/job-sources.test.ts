import { describe, expect, it } from "vite-plus/test";
import { canFetchFrom, getJobSource, JOB_SOURCES } from "./job-sources";
import { VERIFIED_JOB_SOURCES, MARKETS } from "./markets";

describe("job-source registry", () => {
	it("has unique IDs", () => {
		const ids = JOB_SOURCES.map((entry) => entry.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it("never marks a source permitted without scope, evidence and a named authoriser", () => {
		for (const entry of JOB_SOURCES) {
			if (entry.approval.status !== "permitted") continue;
			expect(entry.approval.scope).toBeTruthy();
			expect(entry.approval.evidence.length).toBeGreaterThan(0);
			expect(entry.approval.authorizedBy).toBeTruthy();
			expect(entry.approval.authorizedOn).toBeTruthy();
		}
	});

	it("has no permitted source yet: no terms are cleared without documented authorization", () => {
		expect(JOB_SOURCES.filter((entry) => entry.approval.status === "permitted")).toEqual([]);
	});

	it("refuses to fetch from any source, even with the operator switch on", () => {
		for (const entry of JOB_SOURCES) {
			expect(canFetchFrom(entry.id, true).allowed).toBe(false);
			expect(canFetchFrom(entry.id, false).allowed).toBe(false);
		}
		expect(canFetchFrom("not-registered", true)).toEqual({ allowed: false, reason: "unknown-source" });
	});

	it("keeps approval and technical availability separate: the inherited link reader exists but is not approved", () => {
		const reader = getJobSource("arbitrary-url");
		expect(reader?.technical.adapter).toBe("available");
		expect(canFetchFrom("arbitrary-url", true)).toEqual({ allowed: false, reason: "not-approved" });
	});

	it("keeps the licence-required feed and the unreviewed boards out of reach, with the reason on record", () => {
		expect(getJobSource("adzuna")?.approval.status).toBe("licence-required");
		for (const id of ["greenhouse", "lever", "ashby", "usajobs"]) {
			expect(getJobSource(id)?.approval.status).toBe("unreviewed");
			expect(getJobSource(id)?.approval.evidence.length).toBeGreaterThan(0);
		}
	});

	it("does not let a market claim coverage from a source that is not verified", () => {
		expect(VERIFIED_JOB_SOURCES).toEqual([]);
		for (const market of MARKETS) expect(market.jobSources).toEqual([]);
	});

	it("treats manual entry as always available and not a fetch", () => {
		expect(getJobSource("manual")?.approval.status).toBe("not-applicable");
	});
});
