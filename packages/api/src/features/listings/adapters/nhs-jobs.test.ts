import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { normalizedListingSchema } from "@reactive-resume/schema/listings";
import { parseXml } from "../xml";
import { nhsJobs, nhsJobsBoard, nhsSalary } from "./nhs-jobs";

const feed = parseXml(readFileSync(new URL("./fixtures/nhs-jobs.xml", import.meta.url), "utf8"));
const rows = nhsJobs.normalize(feed, { token: "data" }).map((row) => normalizedListingSchema.parse(row));

describe("nhs-jobs adapter (fixture shape, not live data)", () => {
	it("keeps well-formed vacancies and skips malformed ones", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["9100001", "9100002", "9100003", "9100004"]);
		expect(nhsJobs.countEntries(feed)).toBe(6);
		expect(nhsJobs.normalize({ name: "other", attributes: {}, children: [], text: "" }, { token: "data" })).toEqual([]);
		expect(nhsJobs.countEntries({})).toBeNull();
	});

	it("maps the fields the feed states", () => {
		expect(rows[0]).toMatchObject({
			title: "Data Analyst",
			company: "Northvale Example NHS Foundation Trust",
			kind: "job",
			country: "GB",
			city: "Leeds",
			locations: ["Leeds, LS1 0AA"],
			arrangement: null,
			employmentType: null,
			postedAt: "2026-12-02T14:35:07.000Z",
			deadline: "2026-12-16",
			listingUrl: "https://www.jobs.nhs.uk/candidate/jobadvert/X0001-26-00001",
			applyUrl: "https://www.jobs.nhs.uk/candidate/jobadvert/X0001-26-00001",
		});
		expect(rows[0]?.sponsorship[0]?.state).toBe("offers");
		expect(rows[1]).toMatchObject({
			title: "Digital & Data Project Manager",
			city: "Fernbridge",
			locations: ["Fernbridge, FB2 1ZZ", "Oakhurst, OK3 4ZZ"],
			employmentType: "temporary",
			postedAt: "2026-12-01T09:00:00.000Z",
		});
		expect(rows[2]).toMatchObject({ city: null, employmentType: "temporary" });
		expect(rows[3]).toMatchObject({ kind: "internship", arrangement: "remote", postedAt: null, deadline: null });
	});

	it("keeps pay only when a period is stated", () => {
		expect(rows.map((row) => row.salary)).toEqual([
			null,
			{ min: 31049, max: 37796, currency: "GBP", period: "year" },
			null,
			null,
		]);
		expect(nhsSalary("£13.21 an hour")).toEqual({ min: 13.21, max: 13.21, currency: "GBP", period: "hour" });
		expect(nhsSalary("£28392.00 to £31157.00 per annum")).toMatchObject({ min: 28392, max: 31157, period: "year" });
		expect(nhsSalary("£31,049 to £37,796 a year pro rata")).toBeNull();
		expect(nhsSalary("Band 5")).toBeNull();
		expect(nhsSalary("£40,000 to £30,000 a year")).toBeNull();
	});

	it("builds one search per board", () => {
		expect(nhsJobs.boardUrl({ token: "latest" })).toBe(
			"https://www.jobs.nhs.uk/api/v1/search_xml?sort=publicationDateDesc",
		);
		expect(nhsJobs.boardUrl({ token: "nurse" })).toBe(
			"https://www.jobs.nhs.uk/api/v1/search_xml?keyword=nurse&sort=publicationDateDesc",
		);
		expect(nhsJobs.boardUrl({ token: "data-analyst.leeds" })).toBe(
			"https://www.jobs.nhs.uk/api/v1/search_xml?keyword=data+analyst&location=leeds&sort=publicationDateDesc",
		);
		expect(nhsJobsBoard("data-analyst.milton-keynes")).toEqual({ keyword: "data analyst", location: "milton keynes" });
	});

	it("accepts only simple ASCII board tokens", () => {
		for (const token of ["latest", "nurse", "data-analyst.leeds"]) expect(nhsJobs.validBoard?.(token)).toBe(true);
		for (const token of ["", "Nurse", "-nurse", "a.b.c", "nurse&page=2", "café", "nurse.leeds/x"])
			expect(nhsJobs.validBoard?.(token)).toBe(false);
	});

	it("is complete only when the page holds every result", () => {
		expect(nhsJobs.isComplete?.(feed)).toBe(false);
		const single = parseXml(
			"<nhsJobs><vacancyDetails><id>1</id></vacancyDetails><totalPages>1</totalPages><totalResults>1</totalResults></nhsJobs>",
		);
		expect(nhsJobs.isComplete?.(single)).toBe(true);
		expect(nhsJobs.isComplete?.(parseXml("<nhsJobs></nhsJobs>"))).toBe(false);
		expect(nhsJobs.isComplete?.({})).toBe(false);
	});
	it("closes each advert at the end of its closing date, since a 10-vacancy page never shows the whole board", () => {
		const dated = rows.filter((row) => row.deadline);
		expect(dated.length).toBeGreaterThan(0);
		for (const row of dated) expect(row.expiresAt).toBe(`${row.deadline}T23:59:59.000Z`);
	});
});
