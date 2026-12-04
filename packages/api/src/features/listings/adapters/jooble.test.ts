import { describe, expect, it } from "vite-plus/test";
import { normalizedListingSchema } from "@reactive-resume/schema/listings";
import fixture from "./fixtures/jooble.json";
import { jooble, joobleBoard } from "./jooble";

const valid = (rows: unknown[]) => rows.map((row) => normalizedListingSchema.parse(row));
const hooks = {
	requestBody: (board: { token: string }) => jooble.requestBody?.(board),
	credentialUrl: (url: string, credentials: { joobleApiKeys?: string }) =>
		jooble.credentialUrl?.(url, credentials) ?? null,
};

describe("jooble adapter (documented fields, synthetic fixture, not a live response)", () => {
	const rows = valid(jooble.normalize(fixture, { token: "uk.data-analyst" }));

	it("keeps jobs with an id, title and https Jooble link, and skips the rest without throwing", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["7100000000000001", "7100000000000002"]);
		expect(jooble.normalize(null, { token: "uk.x" })).toEqual([]);
		expect(jooble.normalize({ jobs: "nope" }, { token: "uk.x" })).toEqual([]);
	});

	it("maps the documented fields and leaves the rest unknown", () => {
		expect(rows[0]).toMatchObject({
			title: "Graduate Data Analyst",
			company: "Fictional Harbour Ltd",
			kind: "job",
			country: "GB",
			city: "Leeds",
			locations: ["Leeds, West Yorkshire"],
			employmentType: "full-time",
			salary: null,
			postedAt: "2026-12-01T09:30:00.000Z",
			deadline: null,
			listingUrl: "https://uk.jooble.org/desc/7100000000000001",
			applyUrl: "https://uk.jooble.org/desc/7100000000000001",
			applicantCount: null,
		});
		expect(rows[0]?.description).toBe(
			"Synthetic posting. Build weekly reports in SQL . Visa sponsorship is available for this role.",
		);
		expect(rows[0]?.sponsorship[0]?.state).toBe("offers");
		expect(rows[1]).toMatchObject({
			company: "Employer not named",
			kind: "internship",
			arrangement: "remote",
			employmentType: null,
			postedAt: null,
		});
	});

	it("parses board tokens and accepts only UK and European country sites", () => {
		expect(joobleBoard("uk.data-analyst.leeds")).toEqual({
			site: "uk",
			country: "GB",
			countryName: "United Kingdom",
			keywords: "data analyst",
			location: "leeds",
		});
		expect(joobleBoard("de.werkstudent.berlin")?.country).toBe("DE");
		expect(jooble.validBoard?.("uk.data-analyst")).toBe(true);
		expect(jooble.validBoard?.("us.data-analyst")).toBe(false);
		expect(jooble.validBoard?.("gb.data-analyst")).toBe(false);
		expect(jooble.validBoard?.("uk.Data Analyst")).toBe(false);
		expect(jooble.validBoard?.("uk")).toBe(false);
		expect(jooble.validBoard?.("uk.a.b.c")).toBe(false);
	});

	it("builds the country site's API URL without the key", () => {
		expect(jooble.boardUrl({ token: "de.werkstudent.berlin" })).toBe("https://de.jooble.org/api");
	});

	it("builds the documented JSON body, searching the whole country when no place is given", () => {
		expect(hooks.requestBody({ token: "uk.data-analyst.leeds" })).toEqual({
			keywords: "data analyst",
			location: "leeds",
			page: 1,
			ResultOnPage: 100,
		});
		expect(hooks.requestBody({ token: "fr.stage-marketing" })).toMatchObject({ location: "France" });
	});

	it("puts the key in the path, and returns null when no key is configured", () => {
		const keys = "uk=test key/1, de=de-key";
		expect(hooks.credentialUrl("https://uk.jooble.org/api", { joobleApiKeys: keys })).toBe(
			"https://uk.jooble.org/api/test%20key%2F1",
		);
		expect(hooks.credentialUrl("https://de.jooble.org/api", { joobleApiKeys: keys })).toBe(
			"https://de.jooble.org/api/de-key",
		);
		// A country without its own key is not read: a key works only on the site that issued it.
		expect(hooks.credentialUrl("https://fr.jooble.org/api", { joobleApiKeys: keys })).toBeNull();
		expect(hooks.credentialUrl("https://uk.jooble.org/api", {})).toBeNull();
		expect(hooks.credentialUrl("https://uk.jooble.org/api", { joobleApiKeys: "uk= " })).toBeNull();
	});

	it("counts entries and is complete only when totalCount fits in this page", () => {
		expect(jooble.countEntries(fixture)).toBe(6);
		expect(jooble.countEntries({})).toBeNull();
		expect(jooble.isComplete?.(fixture)).toBe(false);
		expect(jooble.isComplete?.({ totalCount: 1, jobs: [{}] })).toBe(true);
		expect(jooble.isComplete?.({ jobs: [] })).toBe(false);
	});
});
