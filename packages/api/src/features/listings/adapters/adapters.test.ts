import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { normalizedListingSchema } from "@reactive-resume/schema/listings";
import { parseXml } from "../xml";
import { adzuna, adzunaBoard } from "./adzuna";
import { apprenticeships } from "./apprenticeships";
import { arbeitnow } from "./arbeitnow";
import { ashby } from "./ashby";
import adzunaFixture from "./fixtures/adzuna.json";
import apprenticeshipsFixture from "./fixtures/apprenticeships.json";
import arbeitnowFixture from "./fixtures/arbeitnow.json";
import ashbyFixture from "./fixtures/ashby.json";
import greenhouseFixture from "./fixtures/greenhouse.json";
import himalayasFixture from "./fixtures/himalayas.json";
import jobicyFixture from "./fixtures/jobicy.json";
import jobtechFixture from "./fixtures/jobtech.json";
import leverFixture from "./fixtures/lever.json";
import navEntryFixture from "./fixtures/nav-entry.json";
import navFeedFixture from "./fixtures/nav-feed.json";
import recruiteeFixture from "./fixtures/recruitee.json";
import reedFixture from "./fixtures/reed.json";
import smartrecruitersDetailFixture from "./fixtures/smartrecruiters-detail.json";
import smartrecruitersFixture from "./fixtures/smartrecruiters.json";
import usajobsFixture from "./fixtures/usajobs.json";
import workableFixture from "./fixtures/workable.json";
import { greenhouse } from "./greenhouse";
import { himalayas } from "./himalayas";
import { jobicy } from "./jobicy";
import { jobtech, stockholmToIso } from "./jobtech";
import { lever } from "./lever";
import { nav, navBoard } from "./nav";
import { personio } from "./personio";
import { recruitee } from "./recruitee";
import { reed, reedBoard } from "./reed";
import { smartrecruiters } from "./smartrecruiters";
import { usajobs } from "./usajobs";
import { workable } from "./workable";

const valid = (rows: unknown[]) => rows.map((row) => normalizedListingSchema.parse(row));

describe("greenhouse adapter (fixture shape, not a live board)", () => {
	const rows = valid(greenhouse.normalize(greenhouseFixture, { token: "fixtureco" }));
	it("keeps well-formed jobs, skips malformed ones and never throws", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["4001", "4002"]);
	});
	it("turns escaped HTML into text, with no script left", () => {
		expect(rows[0]?.description).toBe("Analyse data with SQL.\n\nVisa sponsorship is available for this role.");
	});
	it("reads place, arrangement, kind and team only from what is stated", () => {
		expect(rows[0]).toMatchObject({ country: "GB", city: "London", kind: "job", team: "Insights", arrangement: null });
		expect(rows[1]).toMatchObject({ country: "US", arrangement: "remote", kind: "internship", employmentType: null });
	});
	it("does not map pay whose period the vendor does not state", () => {
		expect(rows[0]?.salary).toBeNull();
	});
	it("quotes sponsorship evidence from the text", () => {
		expect(rows[0]?.sponsorship).toEqual([
			{ state: "offers", quote: "Visa sponsorship is available for this role.", field: "posting-text" },
		]);
		expect(rows[1]?.sponsorship[0]?.state).toBe("denies");
	});
	it("never supplies an applicant count", () => {
		expect(rows.every((row) => row.applicantCount === null)).toBe(true);
	});
	it("builds the documented board URL for the token", () => {
		expect(greenhouse.boardUrl({ token: "a b" })).toBe(
			"https://boards-api.greenhouse.io/v1/boards/a%20b/jobs?content=true",
		);
	});
});

describe("lever adapter (fixture shape, not a live board)", () => {
	const rows = valid(lever.normalize(leverFixture, { token: "fixtureco" }));
	it("keeps postings with an id, title and link", () => {
		expect(rows.map((row) => row.title)).toEqual(["Backend Engineer", "Data Science Intern"]);
	});
	it("maps pay only for a supported period and keeps its own currency", () => {
		expect(rows[0]?.salary).toEqual({ min: 70000, max: 90000, currency: "EUR", period: "year" });
		expect(rows[1]?.salary).toBeNull();
	});
	it("maps documented fields", () => {
		expect(rows[0]).toMatchObject({
			country: "DE",
			city: "Berlin",
			arrangement: "hybrid",
			employmentType: "full-time",
			team: "Platform",
		});
		expect(rows[1]).toMatchObject({ country: "NL", kind: "internship", arrangement: null });
		expect(rows[0]?.sponsorship[0]?.state).toBe("denies");
	});
});

describe("ashby adapter (fixture shape, not a live board)", () => {
	const rows = valid(ashby.normalize(ashbyFixture, { token: "fixtureco" }));
	it("skips unlisted jobs", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["ab-1", "ab-3"]);
	});
	it("reads published pay with its currency and period", () => {
		expect(rows[0]?.salary).toEqual({ min: 110000, max: 130000, currency: "AUD", period: "year" });
	});
	it("reads place and type", () => {
		expect(rows[0]).toMatchObject({
			country: "AU",
			city: "Sydney",
			arrangement: "hybrid",
			employmentType: "full-time",
			team: "Growth",
		});
		expect(rows[0]?.locations).toEqual(["Sydney, Australia", "Melbourne, Australia"]);
		expect(rows[1]).toMatchObject({ kind: "internship", arrangement: "remote" });
	});
});

describe("usajobs adapter (fixture shape, not the live API)", () => {
	const rows = valid(usajobs.normalize(usajobsFixture, { token: "student" }));
	it("keeps announcements with an id, title and https link, and skips the rest", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["FIXTURE-26-0001", "FIXTURE-26-0002"]);
	});
	it("maps documented fields only", () => {
		expect(rows[0]).toMatchObject({
			title: "Student Trainee (Data Analysis)",
			company: "Fixture Bureau of Statistics",
			team: "Department of Fixtures",
			kind: "internship",
			employmentType: "full-time",
			deadline: "2026-12-15",
			applyUrl: "https://example.test/usajobs/900001/apply",
			applicantCount: null,
		});
		expect(rows[1]).toMatchObject({ kind: "job", employmentType: "part-time", applyUrl: rows[1]?.listingUrl });
	});
	it("quotes who may apply as the announcement words it and does not infer eligibility", () => {
		expect(rows[0]?.description).toContain(
			"Who may apply, as the announcement states it: Current students (fixture wording)",
		);
		expect(rows[0]?.description).toContain("Support analysts with SQL reporting.");
		expect(rows[1]?.description).not.toContain("Who may apply");
	});
	it("keeps published pay in its own currency and period, and drops pay it cannot read", () => {
		expect(rows[0]?.salary).toEqual({ min: 42000, max: 56000.5, currency: "USD", period: "year" });
		expect(rows[1]?.salary).toEqual({ min: 20.5, max: null, currency: "USD", period: "hour" });
	});
	it("quotes sponsorship evidence from the text", () => {
		expect(rows[1]?.sponsorship[0]?.state).toBe("denies");
	});
	it("requests only a known query, at the documented URL", () => {
		expect(usajobs.validBoard?.("student")).toBe(true);
		expect(usajobs.validBoard?.("graduates")).toBe(true);
		expect(usajobs.validBoard?.("../../x")).toBe(false);
		expect(usajobs.boardUrl({ token: "student" })).toBe(
			"https://data.usajobs.gov/api/search?HiringPath=student&ResultsPerPage=500&Page=1",
		);
	});
	it("sends credentials only when both are configured", () => {
		expect(usajobs.requestHeaders?.({})).toBeNull();
		expect(usajobs.requestHeaders?.({ usajobsApiKey: "k" })).toBeNull();
		expect(usajobs.requestHeaders?.({ usajobsApiKey: "k", usajobsContactEmail: "ops@example.test" })).toEqual({
			"user-agent": "ops@example.test",
			"authorization-key": "k",
		});
	});
	it("treats a read as complete only when the source's own total fits in what it returned", () => {
		expect(usajobs.isComplete?.(usajobsFixture)).toBe(true);
		expect(usajobs.isComplete?.({ SearchResult: { SearchResultCountAll: 501, SearchResultItems: [{}] } })).toBe(false);
		expect(usajobs.isComplete?.({})).toBe(false);
	});
});

describe("adapters on hostile input", () => {
	it.each([null, undefined, 5, "text", [], {}, { jobs: "x" }])("returns an empty list for %j", (input) => {
		expect(greenhouse.normalize(input, { token: "x" })).toEqual([]);
		expect(lever.normalize(input, { token: "x" })).toEqual([]);
		expect(ashby.normalize(input, { token: "x" })).toEqual([]);
		expect(usajobs.normalize(input, { token: "x" })).toEqual([]);
	});
});

describe("himalayas adapter (shape from the published specification, not the live feed)", () => {
	const rows = valid(himalayas.normalize(himalayasFixture, { token: "browse" }));
	it("keeps current roles with a link, and keeps that link unchanged", () => {
		expect(rows.map((row) => row.title)).toEqual(["Support Engineer", "Design Intern"]);
		expect(rows[0]?.applyUrl).toBe("https://example.invalid/jobs/1?src=feed");
		expect(rows[0]?.listingUrl).toBe(rows[0]?.applyUrl);
	});
	it("takes one named country, leaves worldwide unknown and does not convert weekly pay", () => {
		expect(rows[0]).toMatchObject({
			country: "DE",
			arrangement: "remote",
			salary: { min: 40000, max: 50000, currency: "EUR", period: "year" },
		});
		expect(rows[1]).toMatchObject({ country: null, locations: ["Worldwide"], salary: null, kind: "internship" });
	});
	it("treats a page with more to come as incomplete, so nothing is closed from it", () => {
		expect(himalayas.isComplete?.(himalayasFixture)).toBe(false);
		expect(himalayas.countEntries(himalayasFixture)).toBe(4);
		expect(himalayas.countEntries({})).toBeNull();
		expect(himalayas.validBoard?.("browse")).toBe(true);
		expect(himalayas.validBoard?.("other")).toBe(false);
	});
});

describe("adzuna adapter (shape from the documented example response, not the live API)", () => {
	const rows = valid(adzuna.normalize(adzunaFixture, { token: "gb.data-analyst" }));
	it("keeps well-formed jobs, skips malformed ones and never throws", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["9000001", "9000002"]);
		expect(adzuna.normalize({}, { token: "gb.x" })).toEqual([]);
		expect(adzuna.countEntries(adzunaFixture)).toBe(5);
		expect(adzuna.countEntries({})).toBeNull();
	});
	it("keeps published pay only, never a predicted one, and reads type and place", () => {
		expect(rows[0]).toMatchObject({
			company: "Fictional Harbour Ltd",
			country: "GB",
			city: "Leeds",
			employmentType: "full-time",
			salary: { min: 26000, max: 30000, currency: "GBP", period: "year" },
		});
		expect(rows[1]).toMatchObject({ kind: "internship", employmentType: "part-time", salary: null });
		// The same posting from the German site is in euros; a country with no listed currency gets no pay.
		const german = valid(adzuna.normalize(adzunaFixture, { token: "de.data-analyst" }));
		expect(german[0]?.salary).toMatchObject({ currency: "EUR", period: "year" });
		const other = valid(adzuna.normalize(adzunaFixture, { token: "br.analista" }));
		expect(other[0]?.salary).toBeNull();
	});
	it("reads a board as one country and one search, and needs the operator's keys", () => {
		expect(adzunaBoard("gb.data-analyst")).toEqual({ country: "gb", what: "data analyst" });
		expect(adzuna.validBoard?.("data-analyst")).toBe(false);
		expect(adzuna.boardUrl({ token: "de.werkstudent" })).toMatch(
			/^https:\/\/api\.adzuna\.com\/v1\/api\/jobs\/de\/search\/1\?.*what=werkstudent/,
		);
		expect(adzuna.boardUrl({ token: "gb.data-analyst" })).not.toMatch(/app_key/);
		expect(adzuna.credentialQuery?.({})).toBeNull();
		expect(adzuna.credentialQuery?.({ adzunaAppId: "id", adzunaAppKey: "key" })).toEqual({
			app_id: "id",
			app_key: "key",
		});
	});
});

describe("reed adapter (field names inferred from the documented labels, not the live API)", () => {
	const rows = valid(reed.normalize(reedFixture, { token: "data-analyst.leeds" }));
	it("keeps entries with a Reed link, skips the rest and never throws", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["51000001", "51000002"]);
		expect(reed.countEntries(reedFixture)).toBe(5);
		expect(reed.isComplete?.(reedFixture)).toBe(false);
	});
	it("reads dates, place and type, and leaves pay out because the period and currency are not stated", () => {
		expect(rows[0]).toMatchObject({
			company: "Fictional Harbour Ltd",
			country: "GB",
			postedAt: "2026-12-01T00:00:00.000Z",
			deadline: "2026-12-31",
			expiresAt: "2026-12-31T00:00:00.000Z",
			salary: null,
		});
		expect(rows[1]).toMatchObject({ kind: "internship", description: "Synthetic internship." });
	});
	it("yields nothing from a response with other field names, so the poller quarantines it", () => {
		const other = { jobs: [{ id: 1, title: "x", url: "https://www.reed.co.uk/jobs/x/1" }] };
		expect(reed.normalize(other, { token: "x" })).toEqual([]);
		expect(reed.countEntries(other)).toBeNull();
		const renamed = { results: [{ JobId: 1, JobTitle: "x", JobUrl: "https://www.reed.co.uk/jobs/x/1" }] };
		expect(reed.countEntries(renamed)).toBe(1);
		expect(reed.normalize(renamed, { token: "x" })).toEqual([]);
	});
	it("reads a board as keywords and an optional place, and needs the operator's key", () => {
		expect(reedBoard("data-analyst.leeds")).toEqual({ keywords: "data analyst", location: "leeds" });
		expect(reedBoard("data-analyst")).toEqual({ keywords: "data analyst", location: null });
		expect(reed.boardUrl({ token: "data-analyst.leeds" })).toBe(
			"https://www.reed.co.uk/api/1.0/search?keywords=data+analyst&resultsToTake=100&locationName=leeds",
		);
		expect(reed.requestHeaders?.({})).toBeNull();
		expect(reed.requestHeaders?.({ reedApiKey: "key" })).toEqual({ authorization: `Basic ${btoa("key:")}` });
	});
});

describe("arbeitnow adapter (shape from the documented response, not checked live)", () => {
	const rows = valid(arbeitnow.normalize(arbeitnowFixture, { token: "latest" }));
	it("keeps entries with an Arbeitnow link and an employer, and never throws", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["werkstudent-data-fictional-berlin-1", "remote-designer-2"]);
		expect(arbeitnow.countEntries(arbeitnowFixture)).toBe(4);
		expect(arbeitnow.isComplete?.(arbeitnowFixture)).toBe(false);
		expect(arbeitnow.normalize({}, { token: "latest" })).toEqual([]);
	});
	it("reads place, remote work, type, tags and the creation time, and leaves pay out", () => {
		expect(rows[0]).toMatchObject({
			city: "Berlin",
			employmentType: "part-time",
			skills: ["Data", "SQL"],
			postedAt: new Date(1796391084 * 1000).toISOString(),
			salary: null,
		});
		expect(rows[1]).toMatchObject({ arrangement: "remote", employmentType: "full-time" });
	});
	it("offers a latest board and a visa-sponsorship board, and needs no key", () => {
		expect(arbeitnow.validBoard?.("visa")).toBe(true);
		expect(arbeitnow.validBoard?.("anything")).toBe(false);
		expect(arbeitnow.boardUrl({ token: "visa" })).toBe(
			"https://www.arbeitnow.com/api/job-board-api?visa_sponsorship=true",
		);
		expect(arbeitnow.requestHeaders).toBeUndefined();
	});
});

describe("jobicy adapter (field names from a live response, values synthetic)", () => {
	const rows = valid(jobicy.normalize(jobicyFixture, { token: "uk" }));
	it("keeps jobs with a Jobicy link, and reads the cursor", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["900001", "900002"]);
		expect(jobicy.countEntries(jobicyFixture)).toBe(3);
		expect(jobicy.isComplete?.(jobicyFixture)).toBe(false);
	});
	it("reads remote work, one place, pay with its period, expiry and the plain text", () => {
		expect(rows[0]).toMatchObject({
			country: "GB",
			arrangement: "remote",
			employmentType: "full-time",
			salary: { min: 30000, max: 36000, currency: "GBP", period: "year" },
			expiresAt: "2026-12-31T23:59:59.000Z",
			description: "Work with SQL and dashboards.",
			applyUrl: "https://jobicy.com/jobs/900001-junior-data-analyst",
		});
	});
	it("does not pick one country from a list of accepted countries", () => {
		expect(rows[1]).toMatchObject({ country: null, kind: "internship", salary: null });
		expect(rows[1]?.locations).toEqual(["Germany", "Netherlands", "UK"]);
		expect(rows[1]?.sponsorship[0]?.state).toBe("denies");
	});
	it("only accepts UK and European place slugs", () => {
		expect(jobicy.validBoard?.("germany")).toBe(true);
		expect(jobicy.validBoard?.("usa")).toBe(false);
		expect(jobicy.boardUrl({ token: "uk" })).toBe("https://jobicy.com/api/jobs?count=100&geo=uk");
	});
});

describe("jobtech adapter (Sweden; field names from a live response, values synthetic)", () => {
	const rows = valid(jobtech.normalize(jobtechFixture, { token: "latest" }));
	it("skips removed ads and reads totals", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["77000001", "77000002"]);
		expect(jobtech.isComplete?.(jobtechFixture)).toBe(false);
	});
	it("reads Swedish local time with the right offset, hours, place and apply link", () => {
		expect(rows[0]).toMatchObject({
			country: "SE",
			city: "Solna",
			employmentType: "full-time",
			postedAt: "2026-12-03T09:25:05.000Z",
			expiresAt: "2026-07-01T10:00:00.000Z",
			deadline: "2026-12-20",
			applyUrl: "https://jobs.fiktiva.example/apply/1",
		});
		expect(rows[1]).toMatchObject({ kind: "internship", employmentType: "part-time", city: "Malmö" });
		expect(stockholmToIso("not a time")).toBeNull();
	});
	it("searches by keyword or lists the newest ads", () => {
		expect(jobtech.boardUrl({ token: "latest" })).toBe(
			"https://jobsearch.api.jobtechdev.se/search?limit=100&sort=pubdate-desc",
		);
		expect(jobtech.boardUrl({ token: "data-analyst" })).toContain("q=data+analyst");
	});
});

describe("recruitee adapter (shape from the reference, not checked live)", () => {
	const rows = valid(recruitee.normalize(recruiteeFixture, { token: "fictionalbikes" }));
	it("keeps offers with a careers link", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["5001", "5002"]);
	});
	it("reads place, arrangement, type, pay and time, and quotes sponsorship", () => {
		expect(rows[0]).toMatchObject({
			country: "NL",
			city: "Amsterdam",
			arrangement: "hybrid",
			employmentType: "full-time",
			team: "Engineering",
			salary: { min: 3200, max: 3800, currency: "EUR", period: "month" },
			postedAt: "2026-11-02T10:00:00.000Z",
		});
		expect(rows[0]?.sponsorship[0]?.state).toBe("offers");
	});
	it("never uses an apply link off the employer's Recruitee site, and leaves empty pay out", () => {
		expect(rows[1]).toMatchObject({
			kind: "internship",
			applyUrl: "https://fictionalbikes.recruitee.com/o/marketing-internship",
			salary: null,
		});
		expect(recruitee.validBoard?.("bad.host/x")).toBe(false);
	});
});

describe("workable adapter (shape from the reference, not checked live)", () => {
	const rows = valid(workable.normalize(workableFixture, { token: "imaginaryrobotics" }));
	it("keeps jobs on Workable, with the account name as employer", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["AB12CD34", "EF56GH78"]);
		expect(rows[0]?.company).toBe("Imaginary Robotics");
	});
	it("reads place, arrangement and type", () => {
		expect(rows[0]).toMatchObject({
			country: "IE",
			city: "Dublin",
			arrangement: "hybrid",
			employmentType: "full-time",
			postedAt: "2026-11-20T00:00:00.000Z",
		});
		expect(rows[1]).toMatchObject({ country: "GB", arrangement: "remote", kind: "internship" });
	});
});

describe("find an apprenticeship adapter (field names from the documentation, container unverified)", () => {
	const rows = valid(apprenticeships.normalize(apprenticeshipsFixture, { token: "latest" }));
	it("keeps vacancies on gov.uk and reads paging", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["VAC1000000001", "VAC1000000002"]);
		expect(apprenticeships.isComplete?.(apprenticeshipsFixture)).toBe(false);
	});
	it("shows a stated wage, never a minimum-wage label as an amount", () => {
		expect(rows[0]).toMatchObject({
			country: "GB",
			employmentType: "apprenticeship",
			salary: { min: 21000, max: 21000, currency: "GBP", period: "year" },
			deadline: "2027-01-15",
			locations: ["Leeds, LS1 1AA"],
		});
		expect(rows[1]).toMatchObject({ salary: null, locations: ["Across England"] });
	});
	it("needs the operator's key", () => {
		expect(apprenticeships.requestHeaders?.({})).toBeNull();
		expect(apprenticeships.requestHeaders?.({ apprenticeshipsApiKey: "key" })).toEqual({
			"Ocp-Apim-Subscription-Key": "key",
			"X-Version": "2",
		});
	});
});

describe("personio adapter (shape from Personio's own public feed, values synthetic)", () => {
	const feed = parseXml(readFileSync(new URL("./fixtures/personio.xml", import.meta.url), "utf8"));
	const rows = valid(personio.normalize(feed, { token: "fictionallogistics", label: "Fictional Logistics" }));
	it("keeps positions whose apply link is on the employer's Personio site", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["1000001", "1000002"]);
		expect(personio.countEntries(feed)).toBe(3);
		expect(personio.countEntries({ jobs: [] })).toBeNull();
		expect(personio.format).toBe("xml");
	});
	it("reads offices, schedule, keywords, pay with its period and the text, without guessing a country", () => {
		expect(rows[0]).toMatchObject({
			company: "Fictional Logistics GmbH",
			city: "Berlin",
			country: null,
			locations: ["Berlin", "Hamburg"],
			employmentType: "part-time",
			skills: ["SQL", "Python"],
			salary: { min: 18.5, max: null, currency: "EUR", period: "hour" },
			postedAt: "2026-11-26T16:55:38.000Z",
			team: "Data",
		});
		expect(rows[0]?.description).not.toContain("x()");
		expect(rows[0]?.sponsorship[0]?.state).toBe("offers");
	});
	it("uses the board's name when a position has no subcompany, and reads remote and internships", () => {
		expect(rows[1]).toMatchObject({
			company: "Fictional Logistics",
			kind: "internship",
			arrangement: "remote",
			city: null,
			salary: null,
		});
		expect(rows[1]?.description).toContain("Campaigns.");
		expect(valid(personio.normalize(feed, { token: "fictionallogistics" })).map((row) => row.externalId)).toEqual([
			"1000001",
		]);
	});
});

describe("smartrecruiters adapter (shape from a live public company, values synthetic)", () => {
	const rows = valid(smartrecruiters.normalize(smartrecruitersFixture, { token: "FictionalGroup" }));
	it("reads the list, which has no job text, and pages", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["744000000000001", "744000000000002"]);
		expect(smartrecruiters.isComplete?.(smartrecruitersFixture)).toBe(false);
		expect(rows[0]).toMatchObject({
			country: "GB",
			city: "Leeds",
			arrangement: "hybrid",
			employmentType: "full-time",
			team: "Engineering",
			description: "",
			listingUrl: "https://jobs.smartrecruiters.com/FictionalGroup/744000000000001",
		});
		expect(rows[1]).toMatchObject({ country: "DE", arrangement: "remote", kind: "internship" });
	});
	it("completes a new posting from its detail call", () => {
		const details = smartrecruiters.details;
		const first = rows[0];
		if (!details || !first) throw new Error("missing");
		expect(details.url(first, { token: "FictionalGroup" })).toBe(
			"https://api.smartrecruiters.com/v1/companies/FictionalGroup/postings/744000000000001",
		);
		const merged = details.merge(first, smartrecruitersDetailFixture);
		expect(merged).toMatchObject({
			listingUrl: "https://jobs.smartrecruiters.com/FictionalGroup/744000000000001-graduate-engineer",
			applyUrl: "https://jobs.smartrecruiters.com/FictionalGroup/744000000000001-graduate-engineer?oga=true",
		});
		expect(merged?.description).toContain("Design bridges.");
		expect(merged?.sponsorship[0]?.state).toBe("denies");
		expect(valid(merged ? [merged] : [])).toHaveLength(1);
	});
	it("refuses a detail for another posting, an inactive one or one with no text", () => {
		const details = smartrecruiters.details;
		const second = rows[1];
		if (!details || !second) throw new Error("missing");
		expect(details.merge(second, smartrecruitersDetailFixture)).toBeNull();
		expect(details.merge(rows[0] as never, { ...smartrecruitersDetailFixture, active: false })).toBeNull();
		expect(details.merge(rows[0] as never, { id: "744000000000001", jobAd: { sections: {} } })).toBeNull();
	});
});

describe("nav adapter (Norway; shapes from NAV's feed with its test token, values synthetic)", () => {
	const all = valid(nav.normalize(navFeedFixture, { token: "alle" }));
	it("keeps each ad's latest entry, only when active, and counts what the board would keep", () => {
		expect(all.map((row) => row.externalId)).toEqual([
			"11111111-1111-4111-8111-111111111111",
			"22222222-2222-4222-8222-222222222222",
		]);
		expect(nav.countEntries(navFeedFixture, { token: "alle" })).toBe(2);
		expect(nav.countEntries({}, { token: "alle" })).toBeNull();
		expect(nav.closedIds?.(navFeedFixture, { token: "alle" })).toEqual(["33333333-3333-4333-8333-333333333333"]);
	});
	it("filters by title keyword and municipality, with plain spellings of æ, ø and å", () => {
		const ids = (token: string) => nav.normalize(navFeedFixture, { token }).map((row) => row.externalId.slice(0, 2));
		expect(ids("utvikler")).toEqual(["11"]);
		expect(ids("sjafor")).toEqual(["22"]);
		expect(ids("alle.tromso")).toEqual(["22"]);
		expect(ids("utvikler.bergen")).toEqual([]);
		expect(nav.closedIds?.(navFeedFixture, { token: "alle.oslo" })).toEqual([]);
		expect(navBoard("Bad Token")).toBeNull();
		expect(nav.validBoard?.("utvikler.oslo")).toBe(true);
	});
	it("places the ad in Norway, names the municipality and links the public ad page", () => {
		expect(all[1]).toMatchObject({
			country: "NO",
			city: "Tromsø",
			company: "Påfunnet Transport AS",
			description: "",
			listingUrl: "https://arbeidsplassen.nav.no/stillinger/stilling/22222222-2222-4222-8222-222222222222",
		});
	});
	it("completes a new ad from its entry, without reading the contact list", () => {
		const details = nav.details;
		const first = all[0];
		if (!details || !first) throw new Error("missing");
		expect(details.url(first, { token: "alle" })).toBe(
			"https://pam-stilling-feed.nav.no/api/v1/feedentry/11111111-1111-4111-8111-111111111111",
		);
		const merged = details.merge(first, navEntryFixture);
		expect(merged).toMatchObject({
			applyUrl: "https://jobs.fiktiv.example/apply/1",
			employmentType: "full-time",
			deadline: "2027-01-15",
			postedAt: "2026-12-03T11:57:58.000Z",
			expiresAt: "2027-03-31T22:00:00.000Z",
			title: "Junior utvikler",
		});
		expect(JSON.stringify(merged)).not.toContain("person@example.invalid");
		expect(valid(merged ? [merged] : [])).toHaveLength(1);
		expect(details.merge(first, { ...navEntryFixture, status: "INACTIVE" })).toBeNull();
		expect(details.merge(all[1] as never, navEntryFixture)).toBeNull();
	});
	it("sends the operator's token and starts the read 12 hours back", () => {
		expect(nav.requestHeaders?.({})).toBeNull();
		expect(nav.requestHeaders?.({ navToken: "t" })).toEqual({ authorization: "Bearer t" });
		expect(nav.windowHeaders?.(new Date("2026-12-04T12:00:00Z"))).toEqual({
			"if-modified-since": "Fri, 04 Dec 2026 00:00:00 GMT",
		});
	});
});
