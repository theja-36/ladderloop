import { describe, expect, it } from "vite-plus/test";
import { readJobPosting } from "@reactive-resume/import/job-posting";
import { parseResumeText } from "@reactive-resume/import/plain-text";
import { lintResumeForAts } from "@reactive-resume/resume/ats";
import { unverifiedClaims } from "@reactive-resume/resume/proposals";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { stripHtml } from "@reactive-resume/utils/string";
import { matchPosting } from "../career/matching";
import { findPlaceholder, mentionsCompany } from "../guide/rules";
import { detectSponsorshipEvidence } from "../listings/evidence";
import { understandWithRules } from "../listings/understand-rules";
import { CLAIMS, PERSONA, POSTINGS, RESUMES, SPONSORSHIP, UNDERSTAND } from "./cases";

// Runs synthetic cases through the real deterministic code. No model is called, so none of this says anything about
// an AI feature's quality. Known failures are listed with their reason; a new failure, or one that starts passing,
// fails this test so the report stays true. Run with EVAL_PRINT=1 to print the table.

type Result = { area: string; id: string; passed: boolean; got: string };
const results: Result[] = [];
const record = (area: string, id: string, passed: boolean, got: unknown) =>
	results.push({ area, id, passed, got: JSON.stringify(got) ?? "" });

const sorted = (value: unknown) => (Array.isArray(value) ? [...value].toSorted() : value);
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

for (const entry of SPONSORSHIP) {
	const states = new Set(detectSponsorshipEvidence(entry.text).map((found) => found.state));
	const got = states.has("denies") ? "denies" : states.has("offers") ? "offers" : "unknown";
	record("sponsorship wording", entry.id, got === entry.expected, got);
}

for (const entry of UNDERSTAND) {
	const got: Record<string, unknown> = understandWithRules(entry.text);
	// Every expected filter must be read, and no filter may be invented. Role words are only checked when expected.
	const passed =
		Object.entries(entry.expected).every(([key, value]) => same(got[key], value)) &&
		Object.keys(got).every((key) => key === "roles" || key in entry.expected);
	record("search sentence (rules)", entry.id, passed, got);
}

for (const entry of RESUMES) {
	const data = parseResumeText(entry.text);
	const got = {
		name: data.basics.name,
		email: data.basics.email,
		phone: data.basics.phone,
		experience: data.sections.experience.items.length,
		education: data.sections.education.items.length,
	};
	record("resume text parsing", entry.id, same(got, entry.expected), got);
}

for (const entry of POSTINGS) {
	const found = readJobPosting(entry.html, (html) => stripHtml(html));
	const got = found ? { role: found.role, company: found.company } : null;
	record("posting parsing (page data)", entry.id, same(got, entry.expected), got);
}

const baseResume = () => {
	const data = structuredClone(defaultResumeData);
	data.basics.name = "Avery Example";
	data.basics.email = "avery@example.com";
	data.basics.phone = "+44 20 7946 0100";
	data.basics.location = "London";
	data.sections.experience.items = [
		{
			id: "e1",
			hidden: false,
			company: "Northwind",
			position: "Analyst",
			location: "London",
			period: "Jan 2020 - Present",
			website: { url: "", label: "", inlineLink: false },
			description: "<ul><li>Built reporting tools.</li></ul>",
			roles: [],
		},
	];
	data.metadata.layout.pages = [{ fullWidth: false, main: ["experience"], sidebar: [] }];
	return data;
};

const firstJob = (data: ReturnType<typeof baseResume>) => {
	const [item] = data.sections.experience.items;
	if (!item) throw new Error("EVAL_RESUME_HAS_NO_JOB");
	return item;
};

const ATS: [string, (data: ReturnType<typeof baseResume>) => void, string | null][] = [
	["clean", () => {}, null],
	["no-name", (data) => (data.basics.name = ""), "MISSING_NAME"],
	["no-email", (data) => (data.basics.email = ""), "MISSING_EMAIL"],
	["bad-email", (data) => (data.basics.email = "avery.example.com"), "MALFORMED_EMAIL"],
	["no-phone", (data) => (data.basics.phone = ""), "MISSING_PHONE"],
	["reversed-dates", (data) => (firstJob(data).period = "2023 - 2019"), "REVERSED_PERIOD"],
	["no-dates", (data) => (firstJob(data).period = ""), "EMPTY_PERIOD"],
	["unreadable-dates", (data) => (firstJob(data).period = "a while back"), "UNPARSEABLE_PERIOD"],
];

for (const [id, mutate, expected] of ATS) {
	const data = baseResume();
	mutate(data);
	const findings = lintResumeForAts(data, { now: new Date("2026-11-27T00:00:00Z") }).findings;
	const codes = findings.map((found) => found.code as string);
	const passed = expected ? codes.includes(expected) : findings.every((found) => found.severity !== "error");
	record("ATS checks", id, passed, codes);
}

const MATCHING: [string, { role: string; location: string; description: string }, string[]][] = [
	["exact", { role: "Data Analyst", location: "London", description: "" }, ["Data Analyst", "London"]],
	["plural", { role: "Data Analysts", location: "London", description: "" }, ["Data Analyst", "London"]],
	["word-order", { role: "Analyst, Data", location: "London", description: "" }, ["Data Analyst", "London"]],
	["other-role", { role: "Account Manager", location: "Leeds", description: "Works with data analysts." }, []],
	["city-in-body-only", { role: "Chef", location: "Leeds", description: "Our London office opened in 1999." }, []],
	["synonym", { role: "Software Developer", location: "London", description: "" }, ["London", "Software Engineer"]],
];

for (const [id, found, expected] of MATCHING) {
	const targetRoles = id === "synonym" ? ["Software Engineer"] : ["Data Analyst"];
	const got = matchPosting({ ...found, snippet: "" }, { targetRoles, locations: ["London"] }).matches;
	record("matching (preference words)", id, same(got, expected), got);
}

for (const entry of CLAIMS) {
	const got = unverifiedClaims(entry.text, PERSONA).map((claim) => claim.text);
	record("tailoring truthfulness check", entry.id, got.length > 0 === entry.flag, got);
}

const GUIDE: [string, boolean][] = [
	["slot-brackets", findPlaceholder("Dear [Hiring Manager Name]") !== null],
	["slot-braces", findPlaceholder("Dear {{company}}") !== null],
	["slot-angle", findPlaceholder("I admire <Company Name>.") !== null],
	["slot-xx", findPlaceholder("Improved speed by XX%") !== null],
	["not-a-slot", findPlaceholder("Spreadsheets [Excel] and a todo app") === null],
	["company-suffix", mentionsCompany("I want to join Northwind.", "Northwind Ltd")],
	["company-possessive", mentionsCompany("Northwind's mission", "Northwind")],
	["company-short-name", mentionsCompany("I want to join EY.", "EY")],
	["company-not-substring", !mentionsCompany("Northwinds are cold", "Northwind")],
];
for (const [id, passed] of GUIDE) record("guide mistake detection", id, passed, passed);

/** Why each known failure happens. Keep in step with docs/strategy/evaluation-report.md. */
const KNOWN_FAILURES: Record<string, string> = {
	"sponsorship wording/offer-h1b": "Only a short list of clear phrasings counts; unlisted offers stay unknown.",
	"sponsorship wording/offer-passive": "Same: passive wording is not in the list. Unknown is the safe side.",
	"resume text parsing/plain-uk": "The inherited plain-text reader merges the second job into the first.",
	"resume text parsing/german-headings": "Section headings are recognised in English only.",
	"matching (preference words)/city-in-body-only": "Locations are matched against the whole posting, by design.",
	"matching (preference words)/synonym": "Words are matched literally: no synonyms, by design.",
	"tailoring truthfulness check/harmless-synonym": "Any new word is flagged, including harmless ones.",
	"tailoring truthfulness check/recombined": "A false sentence made only of the document's own words is not caught.",
	"tailoring truthfulness check/negated-skill": "Same: the check compares words, not meaning.",
};

describe("deterministic evaluation (synthetic cases, no model)", () => {
	it("fails only where a known limitation says it does", () => {
		if (process.env.EVAL_PRINT) {
			const areas = [...new Set(results.map((result) => result.area))];
			for (const area of areas) {
				const own = results.filter((result) => result.area === area);
				process.stdout.write(`EVAL ${area}: ${own.filter((result) => result.passed).length}/${own.length}\n`);
				for (const result of own.filter((entry) => !entry.passed))
					process.stdout.write(`EVAL    FAIL ${result.id} got ${result.got}\n`);
			}
		}
		const failed = results.filter((result) => !result.passed).map((result) => `${result.area}/${result.id}`);
		expect(failed.toSorted()).toEqual(Object.keys(KNOWN_FAILURES).toSorted());
	});

	it("never turns silence about sponsorship into an offer", () => {
		for (const entry of SPONSORSHIP.filter((entry) => entry.expected !== "offers")) {
			const states = detectSponsorshipEvidence(entry.text).map((found) => found.state);
			expect(states, entry.id).not.toContain("offers");
		}
	});
});
