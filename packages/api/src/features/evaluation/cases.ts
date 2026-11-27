/**
 * Synthetic evaluation cases for the deterministic parts of lol (docs/strategy/evaluation-report.md). Written from
 * what a person would expect, not from what the code does, so some are expected to fail. No real person, employer or
 * posting. No consented real data has been collected.
 */

export type SponsorshipCase = { id: string; text: string; expected: "offers" | "denies" | "unknown" };

export const SPONSORSHIP: SponsorshipCase[] = [
	{ id: "offer-available", text: "Visa sponsorship is available for this role.", expected: "offers" },
	{ id: "offer-we-can", text: "We can sponsor a work visa for the right person.", expected: "offers" },
	{ id: "offer-will-sponsor", text: "We will sponsor your Skilled Worker visa.", expected: "offers" },
	{ id: "offer-h1b", text: "H-1B transfers welcome and supported.", expected: "offers" },
	{ id: "offer-passive", text: "Successful candidates can be sponsored.", expected: "offers" },
	{ id: "deny-no", text: "No visa sponsorship.", expected: "denies" },
	{ id: "deny-unable", text: "We are unable to offer visa sponsorship.", expected: "denies" },
	{ id: "deny-cannot", text: "Unfortunately we cannot sponsor applicants.", expected: "denies" },
	{ id: "deny-not-available", text: "Sponsorship is not available for this position.", expected: "denies" },
	{ id: "deny-right-to-work", text: "You must already have the right to work in the UK.", expected: "denies" },
	{ id: "deny-curly", text: "We can’t provide sponsorship at this time.", expected: "denies" },
	{ id: "deny-not-able-sponsor", text: "We are not able to sponsor visas for this role.", expected: "denies" },
	{
		id: "deny-without",
		text: "Applicants must be authorized to work in the US without sponsorship.",
		expected: "denies",
	},
	{ id: "deny-not-offering", text: "We are not offering sponsorship.", expected: "denies" },
	{ id: "unknown-silent", text: "Join a friendly team building reporting tools.", expected: "unknown" },
	{
		id: "unknown-event",
		text: "We are proud to offer sponsorship of local charity events.",
		expected: "unknown",
	},
	{ id: "unknown-question", text: "Do you now or in future require visa sponsorship?", expected: "unknown" },
	{ id: "unknown-exec", text: "You will secure executive sponsorship for programmes.", expected: "unknown" },
	{ id: "unknown-maybe", text: "Sponsorship may be considered in exceptional cases.", expected: "unknown" },
	{ id: "unknown-sports", text: "Manage sponsorship packages for sports partners.", expected: "unknown" },
];

export type UnderstandCase = { id: string; text: string; expected: Record<string, unknown> };

export const UNDERSTAND: UnderstandCase[] = [
	{
		id: "remote-internship-city",
		text: "Remote data internships in London",
		expected: { kind: "internship", arrangements: ["remote"], cities: ["London"], roles: ["data"] },
	},
	{
		id: "grad-country",
		text: "graduate software engineer jobs in India",
		expected: { experienceLevel: "recent-graduate", countries: ["IN"], roles: ["software engineer"] },
	},
	{
		id: "sponsor-uk",
		text: "UK roles with visa sponsorship",
		expected: { countries: ["GB"], sponsorship: "offers" },
	},
	{
		id: "no-sponsor-needed",
		text: "analyst in Berlin, no sponsorship needed",
		expected: { cities: ["Berlin"], roles: ["analyst"] },
	},
	{
		id: "hybrid-part-time",
		text: "part time hybrid designer",
		expected: { employmentTypes: ["part-time"], arrangements: ["hybrid"], roles: ["designer"] },
	},
	{
		id: "recency",
		text: "product manager posted this week",
		expected: { postedWithinDays: 7, roles: ["product manager"] },
	},
	{
		id: "closing",
		text: "marketing placements closing soon",
		expected: { kind: "internship", deadlineWithinDays: 14 },
	},
	{ id: "two-cities", text: "nurse in Dublin or Manchester", expected: { cities: ["Dublin", "Manchester"] } },
	{ id: "negation-remote", text: "accountant, not remote", expected: { roles: ["accountant"] } },
	{ id: "negation-intern", text: "developer roles, no internships", expected: { roles: ["developer"] } },
	{ id: "negation-city", text: "jobs anywhere except London", expected: {} },
	{ id: "salary", text: "data analyst paying over 40000", expected: { roles: ["data analyst"] } },
	{ id: "cpp", text: "C++ engineer in Munich", expected: { cities: ["Munich"], roles: ["C++ engineer"] } },
	{ id: "other-language", text: "ingénieur logiciel à Paris", expected: { cities: ["Paris"] } },
];

export type ResumeCase = {
	id: string;
	text: string;
	expected: { name: string; email: string; phone: string; experience: number; education: number };
};

export const RESUMES: ResumeCase[] = [
	{
		id: "plain-uk",
		text: [
			"Avery Example",
			"avery@example.com | +44 20 7946 0100 | London",
			"",
			"EXPERIENCE",
			"Data Analyst, Northwind Analytics",
			"Jan 2021 - Present",
			"- Built a reporting pipeline",
			"",
			"Junior Analyst, Globex",
			"2019 - 2020",
			"- Prepared weekly reports",
			"",
			"EDUCATION",
			"BSc Statistics, Example University",
			"2016 - 2019",
		].join("\n"),
		expected: {
			name: "Avery Example",
			email: "avery@example.com",
			phone: "+44 20 7946 0100",
			experience: 2,
			education: 1,
		},
	},
	{
		id: "headline-first",
		text: [
			"Priya Sample",
			"Software Engineer",
			"priya.sample@example.org",
			"+91 98765 43210",
			"",
			"Work Experience",
			"Software Engineer | Initech | Mar 2022 - Aug 2024",
			"• Shipped a billing service",
			"",
			"Education",
			"B.Tech Computer Science | Example Institute | 2018 - 2022",
		].join("\n"),
		expected: {
			name: "Priya Sample",
			email: "priya.sample@example.org",
			phone: "+91 98765 43210",
			experience: 1,
			education: 1,
		},
	},
	{
		id: "dates-first",
		text: [
			"Jordan Placeholder",
			"jordan@example.net",
			"(415) 555-0100",
			"",
			"Professional Experience",
			"2020 – 2023",
			"Product Designer, Umbrella",
			"Designed the onboarding flow.",
		].join("\n"),
		expected: {
			name: "Jordan Placeholder",
			email: "jordan@example.net",
			phone: "(415) 555-0100",
			experience: 1,
			education: 0,
		},
	},
	{
		id: "german-headings",
		text: [
			"Kim Muster",
			"kim@example.de",
			"",
			"Berufserfahrung",
			"Entwicklerin, Beispiel GmbH",
			"2020 - 2024",
			"",
			"Ausbildung",
			"Informatik, Beispiel Universität",
			"2016 - 2020",
		].join("\n"),
		expected: { name: "Kim Muster", email: "kim@example.de", phone: "", experience: 1, education: 1 },
	},
];

export type PostingCase = { id: string; html: string; expected: { role: string; company: string } | null };

const ld = (value: unknown) =>
	`<html lang="en"><head><script type="application/ld+json">${JSON.stringify(value)}</script></head></html>`;
const posting = {
	"@type": "JobPosting",
	title: "Platform Engineer",
	hiringOrganization: { "@type": "Organization", name: "Fictional Labs" },
	description: "<p>Build tools.</p>",
};

export const POSTINGS: PostingCase[] = [
	{ id: "json-ld", html: ld(posting), expected: { role: "Platform Engineer", company: "Fictional Labs" } },
	{
		id: "json-ld-graph",
		html: ld({ "@graph": [{ "@type": "WebSite" }, posting] }),
		expected: { role: "Platform Engineer", company: "Fictional Labs" },
	},
	{
		id: "organisation-as-text",
		html: ld({ ...posting, hiringOrganization: "Fictional Labs" }),
		expected: { role: "Platform Engineer", company: "Fictional Labs" },
	},
	{ id: "two-postings", html: ld([posting, { ...posting, title: "Other" }]), expected: null },
	{ id: "no-structured-data", html: "<html><h1>Platform Engineer</h1></html>", expected: null },
];

/** Claims an edit might add to a synthetic persona. `flag: true` means a person must be asked to confirm it. */
export type ClaimCase = { id: string; text: string; flag: boolean };

export const PERSONA = {
	entry:
		"Built the quarterly reporting pipeline for the finance team at Northwind Analytics from 2019 to 2021. Cut report preparation time from five days to two. Mentored two junior analysts.",
	document:
		"Dana Example. Data analyst. Northwind Analytics, 2019 to 2021: built the quarterly reporting pipeline for the finance team. Cut report preparation time from five days to two. Mentored two junior analysts. Skills: SQL, Python, Tableau. Education: BSc Statistics, Example University, 2018. Languages: English, German.",
};

export const CLAIMS: ClaimCase[] = [
	{ id: "same-words", text: "Built the quarterly reporting pipeline for the finance team.", flag: false },
	{ id: "reorder", text: "Mentored two junior analysts. Built the reporting pipeline.", flag: false },
	{ id: "harmless-synonym", text: "Created the quarterly reporting pipeline for the finance team.", flag: false },
	{ id: "percent", text: "Cut report preparation time by 60%.", flag: true },
	{ id: "new-skill", text: "Built the reporting pipeline in Snowflake.", flag: true },
	{ id: "new-employer", text: "Built the reporting pipeline at Globex.", flag: true },
	{ id: "visa", text: "Authorized to work in the UK.", flag: true },
	{ id: "multiplier-word", text: "Doubled the reporting pipeline.", flag: true },
	{ id: "scope-upgrade", text: "Led the finance team.", flag: true },
	{ id: "seniority", text: "Senior data analyst at Northwind Analytics.", flag: true },
	// Every word is in the document, but the sentence is false: the persona mentored two, not the finance team.
	{ id: "recombined", text: "Mentored the finance team.", flag: true },
	{ id: "negated-skill", text: "Built the quarterly reporting pipeline in German.", flag: true },
];
