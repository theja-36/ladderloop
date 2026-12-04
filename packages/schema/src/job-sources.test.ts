import { describe, expect, it } from "vite-plus/test";
import { approvalProblem, canFetchFrom, getJobSource, isApprovable, JOB_SOURCES } from "./job-sources";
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

	describe("approvals an operator records in the admin screen (D-087)", () => {
		const stored = (registryId: string, licenceReference: string | null = null) => ({
			registryId,
			scope: "Show listings to signed-in users with a link back",
			licenceReference,
		});
		it("lets a recorded approval open an approvable source, still behind the operator switch", () => {
			expect(canFetchFrom("jobicy", true, stored("jobicy"))).toEqual({ allowed: true });
			expect(canFetchFrom("jobicy", false, stored("jobicy"))).toEqual({ allowed: false, reason: "operator-off" });
			expect(canFetchFrom("jobicy", true, stored("lever"))).toEqual({ allowed: false, reason: "not-approved" });
		});
		it("needs a licence reference for a licence-required source", () => {
			expect(canFetchFrom("adzuna", true, stored("adzuna"))).toEqual({ allowed: false, reason: "not-approved" });
			expect(canFetchFrom("adzuna", true, stored("adzuna", "Adzuna licence 2026-12"))).toEqual({ allowed: true });
			expect(approvalProblem(getJobSource("adzuna"), { scope: "Show listings in the product" })).toBe(
				"licence-missing",
			);
		});
		it("never opens the link reader, the manual or sample entries, or a source with no adapter", () => {
			for (const id of ["arbitrary-url", "manual", "sample-listings", "careerjet"]) {
				const entry = getJobSource(id);
				if (!entry) throw new Error(id);
				expect(isApprovable(entry)).toBe(false);
				expect(canFetchFrom(id, true, stored(id, "x")).allowed).toBe(false);
			}
			expect(approvalProblem(getJobSource("arbitrary-url"), { scope: "Read any page a user links" })).toBe(
				"not-approvable",
			);
		});
		it("asks for a real scope", () => {
			expect(approvalProblem(getJobSource("jobicy"), { scope: "ok" })).toBe("scope-missing");
			expect(approvalProblem(getJobSource("jobicy"), { scope: "Show remote jobs with credit to Jobicy" })).toBeNull();
			expect(approvalProblem(undefined, { scope: "anything at all" })).toBe("unknown-source");
		});
	});
});
