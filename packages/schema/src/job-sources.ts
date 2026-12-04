import z from "zod";

/**
 * The job-source registry (docs/decisions.md D-020, docs/integration-policy.md).
 *
 * Three things are kept apart on purpose:
 * - **approval**: whether lol has documented permission to use the source's data (terms and, where one is needed,
 *   a licence). Only a reviewed entry with evidence and an authoriser can be `permitted`.
 * - **technical availability**: whether an adapter exists and works.
 * - **operator switch**: whether the deployment turned fetching on (`FLAG_ENABLE_JOB_SOURCE_FETCH`, default off).
 *
 * Fetching needs all three. Manual entry needs none: what a user pastes or types is theirs to save.
 */

export const approvalStatusSchema = z.enum([
	"not-applicable",
	"unreviewed",
	"permitted",
	"licence-required",
	"prohibited",
]);
export type ApprovalStatus = z.infer<typeof approvalStatusSchema>;

const evidenceSchema = z.strictObject({
	kind: z.enum(["vendor-docs", "terms", "licence", "written-permission"]),
	/** A URL, or a file in docs/. */
	reference: z.string().min(1),
	/** ISO date it was read or issued. */
	date: z.iso.date(),
	note: z.string().optional(),
});

const sourceSchema = z
	.strictObject({
		id: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
		label: z.string().min(1),
		kind: z.enum(["user-provided", "ats-board", "licensed-feed", "government-feed", "arbitrary-url", "synthetic"]),
		approval: z.strictObject({
			status: approvalStatusSchema,
			/** What the permission covers: which data, how much, for what use. Required once permitted. */
			scope: z.string().optional(),
			restrictions: z.array(z.string()),
			evidence: z.array(evidenceSchema),
			/** Who authorised use, and when. Required once permitted; never filled in on someone's behalf. */
			authorizedBy: z.string().optional(),
			authorizedOn: z.iso.date().optional(),
		}),
		technical: z.strictObject({
			/** Is there an adapter that can run? `none` means nothing could fetch even if approval were given. */
			adapter: z.enum(["none", "planned", "available"]),
		}),
		/** Required wording when records from this source are shown. */
		attribution: z.string().optional(),
	})
	.superRefine((source, ctx) => {
		const { approval } = source;
		if (approval.status === "permitted") {
			for (const field of ["scope", "authorizedBy", "authorizedOn"] as const)
				if (!approval[field])
					ctx.addIssue({ code: "custom", path: ["approval", field], message: `${field} is required once permitted.` });
			if (!approval.evidence.length)
				ctx.addIssue({ code: "custom", path: ["approval", "evidence"], message: "A permitted source needs evidence." });
		}
	});

export type JobSource = z.infer<typeof sourceSchema>;

const source = (entry: z.input<typeof sourceSchema>): JobSource => sourceSchema.parse(entry);

const checked = "2026-11-18";
const VENDOR_CHECK = "docs/audit/source-terms-verification.md";

export const JOB_SOURCES: readonly JobSource[] = [
	source({
		id: "manual",
		label: "Typed or pasted by you",
		kind: "user-provided",
		approval: {
			status: "not-applicable",
			scope: "Content the user supplies about a posting they are applying to.",
			restrictions: ["Stored for that user only", "Never treated as instructions"],
			evidence: [],
		},
		technical: { adapter: "available" },
	}),
	source({
		id: "sample-listings",
		label: "Sample listings (synthetic, for review)",
		kind: "synthetic",
		approval: {
			status: "not-applicable",
			scope: "Invented listings written for this product. They describe no real job and no real employer.",
			restrictions: [
				"Always labelled Sample listing",
				"Never counted as coverage",
				"Served only when FLAG_ENABLE_SAMPLE_LISTINGS is on",
			],
			evidence: [],
		},
		technical: { adapter: "available" },
	}),
	source({
		id: "greenhouse",
		label: "Greenhouse job boards",
		kind: "ats-board",
		approval: {
			status: "unreviewed",
			restrictions: ["Per-employer board tokens only", "Link candidates to the employer's own application page"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://docs.greenhouse.io/job-board.html",
					date: checked,
					note: `GET endpoints are public. No licence for third-party reuse and no rate limits are stated (${VENDOR_CHECK}).`,
				},
			],
		},
		// A parser exists and is fixture-tested (packages/api/src/features/listings/adapters). Not verified against a live
		// board, and approval is still `unreviewed`, so it cannot fetch.
		technical: { adapter: "available" },
	}),
	source({
		id: "lever",
		label: "Lever postings",
		kind: "ats-board",
		approval: {
			status: "unreviewed",
			restrictions: ["Per-employer sites only", "Link candidates to the employer's own application page"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://github.com/lever/postings-api",
					date: checked,
					note: `Published postings are public. No terms section and no GET rate limit are stated (${VENDOR_CHECK}).`,
				},
			],
		},
		technical: { adapter: "available" },
	}),
	source({
		id: "ashby",
		label: "Ashby job boards",
		kind: "ats-board",
		approval: {
			status: "unreviewed",
			restrictions: ["Per-employer boards only", "Link candidates to the employer's own application page"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://developers.ashbyhq.com/docs/public-job-posting-api",
					date: checked,
					note: `Meant for a company's own careers page. No terms or rate limits are stated (${VENDOR_CHECK}).`,
				},
			],
		},
		technical: { adapter: "available" },
	}),
	source({
		id: "usajobs",
		label: "USAJOBS (US federal government jobs)",
		kind: "government-feed",
		approval: {
			// Reviewed terms permit commercial reuse, but D-020 needs a named owner authorisation before `permitted`.
			// None has been given, and no key exists, so this stays unreviewed and cannot fetch.
			status: "unreviewed",
			restrictions: [
				"US federal announcements only; show who may apply as the announcement words it and never infer eligibility",
				"Do not present altered data as official or imply OPM sponsorship",
				"Never say an application was submitted to USAJOBS or an agency: the person applies on USAJOBS",
				"Keep the API key confidential and the registered contact address current; honour rate limits",
			],
			evidence: [
				{
					kind: "terms",
					reference: "https://developer.usajobs.gov/guides/terms-of-service",
					date: "2026-11-19",
					note: "Public data may be used for lawful commercial or noncommercial purposes and redistributed; prior OPM approval is not required (docs/product-v2/first-source-options.md).",
				},
			],
		},
		// A parser exists and is fixture-tested, not verified against the live API.
		technical: { adapter: "available" },
		attribution: "Source: USAJOBS. Check the official announcement before relying on it.",
	}),
	source({
		id: "himalayas",
		label: "Himalayas remote jobs",
		kind: "licensed-feed",
		approval: {
			// The terms allow display on a site the operator runs, but D-020 needs a named owner authorisation.
			status: "unreviewed",
			restrictions: [
				"Keep each apply link unchanged and show a link to Himalayas as the source",
				"Show jobs only in this product: never pass them to other boards, aggregators, feeds or structured data",
				"Remove jobs once they expire (stored listings are closed when their expiry passes)",
				"Honour the rate limits",
			],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://himalayas.app/docs/openapi.json",
					date: "2026-11-27",
					note: "Free to use with attribution. The full API terms page was not read.",
				},
			],
		},
		// A parser exists and is fixture-tested from the published specification, not verified against the live feed.
		technical: { adapter: "available" },
		attribution: "Source: Himalayas (himalayas.app). Apply on the linked page.",
	}),
	source({
		id: "reed",
		label: "Reed (UK)",
		kind: "licensed-feed",
		approval: {
			status: "unreviewed",
			restrictions: [
				"Terms for showing Reed's jobs in another product are not stated: ask Reed in writing first",
				"Compare one real response with the fixture before activation; the field names are not documented",
				"Keep each Reed link unchanged and name Reed as the source",
			],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://www.reed.co.uk/developers/jobseeker",
					date: "2026-12-04",
					note: "Endpoints, parameters and basic-auth key are stated; JSON field names, rate limits and reuse terms are not.",
				},
			],
		},
		// A parser exists with field names inferred from the documented labels; unverified. Needs REED_API_KEY.
		technical: { adapter: "available" },
		attribution: "Source: Reed.co.uk. Apply on the linked page.",
	}),
	source({
		id: "arbeitnow",
		label: "Arbeitnow (Germany and Europe)",
		kind: "licensed-feed",
		approval: {
			status: "licence-required",
			restrictions: [
				"Commercial use needs a paid agreement with Arbeitnow (monthly fee, proposed by the user of the API)",
				"Link back to Arbeitnow; keep each job link unchanged",
				"Do not overload the free API",
			],
			evidence: [
				{
					kind: "terms",
					reference: "https://www.arbeitnow.com/api/job-board-api",
					date: "2026-12-04",
					note: "meta.terms: free public API; link back appreciated; commercial use by agreement for a monthly fee. The full terms of service page was not read.",
				},
			],
		},
		// A parser exists from the documented response; fixture-tested only. No key is needed.
		technical: { adapter: "available" },
		attribution: "Source: Arbeitnow (arbeitnow.com). Apply on the linked page.",
	}),
	source({
		id: "job-market-finland",
		label: "Job Market Finland (Työmarkkinatori)",
		kind: "government-feed",
		approval: {
			status: "unreviewed",
			restrictions: [
				"Accept the terms of use and get credentials from the KEHA Centre",
				'Always show the source: "Source: Job Market Finland\'s customer information system"',
				"Do not pass postings to third parties; remove postings promptly when they are removed there",
				"Do not present the service as official",
			],
			evidence: [
				{
					kind: "terms",
					reference:
						"https://tyomarkkinatori.fi/en/instructions-and-support/interfaces/interfaces-for-job-postings/terms-of-use-for-job-market-finlands-job-posting-apis",
					date: "2026-12-04",
					note: "Terms updated 12.3.2026. The retrieval API is POST with newline-delimited JSON and needs KEHA credentials; no adapter yet.",
				},
			],
		},
		technical: { adapter: "none" },
		attribution: "Source: Job Market Finland's customer information system",
	}),
	source({
		id: "adzuna",
		label: "Adzuna",
		kind: "licensed-feed",
		approval: {
			status: "licence-required",
			restrictions: [
				"A licence is needed for a product that generates revenue or leads",
				'Label each ad "Adzuna" with a link',
			],
			evidence: [
				{
					kind: "terms",
					reference: "https://developer.adzuna.com/docs/terms_of_service",
					date: checked,
					note: `Summary of the terms; re-read at the source before relying on it (${VENDOR_CHECK}).`,
				},
			],
		},
		// A parser exists, fixture-tested from the documented example response (developer.adzuna.com/docs/search, read
		// 2026-12-04); not checked against the live API. Needs ADZUNA_APP_ID and ADZUNA_APP_KEY.
		technical: { adapter: "available" },
		attribution: "Adzuna",
	}),
	// --- UK and Europe sources researched 2026-12-04 (docs/product-v6/uk-europe-sources.md) ---------------------------
	source({
		id: "find-an-apprenticeship",
		label: "Find an apprenticeship (England, Department for Education)",
		kind: "government-feed",
		approval: {
			status: "unreviewed",
			restrictions: [
				"A free subscription key from the DfE developer portal, never shared",
				"Do not mislead people with the content; do not keep exceeding 150 requests per 5 minutes",
				"Open Government Licence v3.0 attribution",
			],
			evidence: [
				{
					kind: "vendor-docs",
					reference:
						"https://developer.apprenticeships.education.gov.uk/Documentation/display-advert-api-v2/description",
					date: "2026-12-04",
					note: "Display Advert API v2: GET /vacancies/vacancy with Ocp-Apim-Subscription-Key and X-Version: 2.",
				},
				{
					kind: "terms",
					reference:
						"https://api-management.manage-apprenticeships.service.gov.uk/third-party-accounts/terms-conditions",
					date: "2026-12-04",
					note: "Content under OGL v3.0 unless stated otherwise. Commercial use, caching and link-back are not addressed.",
				},
			],
		},
		// A parser exists from the documented field names; the list's container name is unverified. Needs APPRENTICESHIPS_API_KEY.
		technical: { adapter: "available" },
		attribution:
			"Contains public sector information from Find an apprenticeship, licensed under the Open Government Licence v3.0.",
	}),
	source({
		id: "jobicy",
		label: "Jobicy (remote jobs open to the UK and Europe)",
		kind: "licensed-feed",
		approval: {
			status: "unreviewed",
			restrictions: [
				"Credit Jobicy with a direct link to the source",
				"Apply buttons go to the job URL Jobicy gives",
				"Mark closed jobs as unavailable; check status at most hourly",
			],
			evidence: [
				{
					kind: "terms",
					reference: "https://jobicy.com/jobs-rss-feed",
					date: "2026-12-04",
					note: "Public API with no key; commercial use including job boards allowed with credit; 30 requests a second per IP. The API's friendlyNotice repeats the credit and apply-link rule.",
				},
			],
		},
		// Fixture-tested from a live response's field names (2026-12-04). No key is needed.
		technical: { adapter: "available" },
		attribution: "Source: Jobicy (jobicy.com). Apply on the linked page.",
	}),
	source({
		id: "jobtech-sweden",
		label: "Arbetsförmedlingen (Sweden) via JobTech JobSearch",
		kind: "government-feed",
		approval: {
			status: "unreviewed",
			restrictions: ["Remove ads the feed marks as removed", "Apply through the link in the ad"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://jobsearch.api.jobtechdev.se/swagger.json",
					date: "2026-12-04",
					note: 'States "Ads are licensed under CC0". No key was needed for a test call. Rate limits not stated; jobtechdev.se would not load.',
				},
			],
		},
		technical: { adapter: "available" },
		attribution: "Source: Arbetsförmedlingen (Platsbanken), via JobTech Dev.",
	}),
	source({
		id: "recruitee",
		label: "Recruitee career sites",
		kind: "ats-board",
		approval: {
			status: "unreviewed",
			restrictions: ["Per-employer subdomains only", "Link candidates to the employer's own application page"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://docs.recruitee.com/reference/offers",
					date: "2026-12-04",
					note: "GET {company}.recruitee.com/api/offers/ declares no security scheme. No reuse terms or rate limits stated.",
				},
			],
		},
		technical: { adapter: "available" },
	}),
	source({
		id: "workable",
		label: "Workable job pages",
		kind: "ats-board",
		approval: {
			status: "unreviewed",
			restrictions: ["Per-employer subdomains only", "Link candidates to the employer's own application page"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://workable.readme.io/reference/jobs-1",
					date: "2026-12-04",
					note: "GET www.workable.com/api/accounts/{subdomain} with no auth; details=true adds descriptions. No reuse terms or rate limits stated.",
				},
			],
		},
		technical: { adapter: "available" },
	}),
	source({
		id: "smartrecruiters",
		label: "SmartRecruiters job postings",
		kind: "ats-board",
		approval: {
			status: "unreviewed",
			restrictions: ["Per-employer company identifiers only", "Link candidates to the employer's own application page"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://developers.smartrecruiters.com/reference/v1listpostings",
					date: "2026-12-04",
					note: "Public postings need no auth; the list has no description, so each new posting gets one detail call. No reuse terms stated.",
				},
			],
		},
		// Shape checked against a public company's postings (2026-12-04). At most 20 detail calls per read.
		technical: { adapter: "available" },
	}),
	source({
		id: "personio",
		label: "Personio job feeds",
		kind: "ats-board",
		approval: {
			status: "unreviewed",
			restrictions: ["Per-employer accounts only", "Link candidates to the employer's own job page"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://developer.personio.de/docs/retrieving-open-job-positions",
					date: "2026-12-04",
					note: "{account}.jobs.personio.de/xml with no auth. The field table omits applyUrl, createdAt and salaryInformation, which Personio's own feed carries.",
				},
			],
		},
		// Shape checked against Personio's own public feed (2026-12-04); the poller reads it as XML.
		technical: { adapter: "available" },
	}),
	source({
		id: "nav-norway",
		label: "NAV arbeidsplassen (Norway) job feed",
		kind: "government-feed",
		approval: {
			status: "unreviewed",
			restrictions: [
				"A production token from NAV by email, with written agreement to the terms",
				"Remove inactive or deleted ads and apply changes immediately",
				"Apply links go to the source's application function",
				"LadderLoop becomes a separate data controller for personal data in the ads",
			],
			evidence: [
				{
					kind: "terms",
					reference: "https://arbeidsplassen.nav.no/vilkar-api",
					date: "2026-12-04",
					note: "Free; republishing allowed. Feed: pam-stilling-feed.nav.no/api/v1/feed (navikt.github.io/pam-stilling-feed). Commercial use not addressed.",
				},
			],
		},
		// Shapes checked with NAV's published test token (2026-12-04): the ad sits under `ad_content`, not `json` as the
		// docs say. Needs NAV_API_TOKEN. Contact details in ads are never read.
		technical: { adapter: "available" },
		attribution: "Source: arbeidsplassen.no (NAV)",
	}),
	source({
		id: "le-forem",
		label: "Le Forem (Wallonia, Belgium) open job data",
		kind: "government-feed",
		approval: {
			status: "unreviewed",
			restrictions: [
				"CC BY-SA 4.0: credit Le Forem and share alike",
				"Anonymous use is capped per day on the open-data portal",
			],
			evidence: [
				{
					kind: "licence",
					reference: "https://www.leforem.be/open-data.html",
					date: "2026-12-04",
					note: "Dataset offres-d-emploi-forem on odwb.be, CC BY-SA 4.0, no description field. A test call hit the portal's anonymous limit of 10,000 calls a day.",
				},
			],
		},
		// Built from the dataset's metadata; records were rate limited when checked (2026-12-04). No description field.
		technical: { adapter: "available" },
		attribution: "Source: Le Forem (CC BY-SA 4.0)",
	}),
	source({
		id: "nhs-jobs",
		label: "NHS Jobs (England and Wales)",
		kind: "government-feed",
		approval: {
			status: "unreviewed",
			restrictions: ["Terms for the self-serve feed were not found; ask NHSBSA before use"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://www.nhsbsa.nhs.uk/join-nhs-jobs/nhs-jobs-integration-and-benefits",
					date: "2026-12-04",
					note: "Self-Serve Job Adverts API gives XML and RSS search feeds; the guidance is subject to change. XML only.",
				},
			],
		},
		// Shape checked against the live XML feed (2026-12-04): 10 vacancies a page; adverts close on their closing date.
		technical: { adapter: "available" },
		attribution: "Source: NHS Jobs",
	}),
	source({
		id: "france-travail",
		label: "France Travail job offers API",
		kind: "government-feed",
		approval: {
			status: "unreviewed",
			restrictions: ["Restricted access through francetravail.io; partners sign a reuse licence"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://www.data.gouv.fr/dataservices/api-offres-demploi",
					date: "2026-12-04",
					note: "Listed as restricted access and currently not exposed while reuse terms are reviewed.",
				},
			],
		},
		technical: { adapter: "none" },
	}),
	source({
		id: "eures",
		label: "EURES (EU job mobility portal)",
		kind: "government-feed",
		approval: {
			status: "licence-required",
			restrictions: ["Vacancy data is exchanged only with EURES members and partners"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://eures.europa.eu/eures-services/how-become-eures-partner-member_en",
					date: "2026-12-04",
					note: "No public vacancy API; membership requires contributing vacancies (Implementing Decision 2017/1257).",
				},
			],
		},
		technical: { adapter: "none" },
	}),
	source({
		id: "careerjet",
		label: "Careerjet (UK and European country sites)",
		kind: "licensed-feed",
		approval: {
			status: "licence-required",
			restrictions: [
				"A publisher key per website, with fixed server IPs declared",
				"Send each end user's IP and browser to Careerjet with every search",
				"No competing service, analytics product, resale or bulk extraction",
			],
			evidence: [
				{
					kind: "terms",
					reference: "https://www.careerjet.com/partners/api/terms-and-conditions",
					date: "2026-12-04",
					note: "Live per-user search with 120-character excerpts and tracking links; not suited to a stored feed.",
				},
			],
		},
		technical: { adapter: "none" },
	}),
	source({
		id: "jooble",
		label: "Jooble (UK and European country sites)",
		kind: "licensed-feed",
		approval: {
			status: "unreviewed",
			restrictions: ["A key per country site", "100 requests a day per key on the free tier"],
			evidence: [
				{
					kind: "vendor-docs",
					reference: "https://jooble.org/api/about",
					date: "2026-12-04",
					note: "POST {cc}.jooble.org/api/{key}. The API pages state no terms for commercial use, attribution or storage; the site terms (2019) forbid republishing site content without written permission. Ask Jooble in writing.",
				},
			],
		},
		// Built from the API documentation only (no key to check a real response). Needs JOOBLE_API_KEYS (uk=KEY,de=KEY).
		technical: { adapter: "available" },
		attribution: "Source: Jooble",
	}),
	source({
		id: "arbitrary-url",
		label: "Any web page you give a link to",
		kind: "arbitrary-url",
		approval: {
			status: "unreviewed",
			restrictions: [
				"No server-side fetching of user-supplied links",
				"Many sites forbid automated reading in their terms",
			],
			evidence: [],
		},
		// The inherited reader exists in the codebase; it is switched off by policy, not removed.
		technical: { adapter: "available" },
	}),
];

export const getJobSource = (id: string): JobSource | undefined => JOB_SOURCES.find((entry) => entry.id === id);

/**
 * An operator's approval recorded in the database (D-087): the admin read the entry's terms and restrictions and
 * approved use within `scope`. Only the fields the gate needs.
 */
export type StoredApproval = { registryId: string; scope: string; licenceReference: string | null };

/** The statuses an operator may set when editing terms (D-088). Never "permitted": approval is its own record. */
export const EDITABLE_TERMS_STATUSES = ["unreviewed", "licence-required", "prohibited"] as const;
export type EditableTermsStatus = (typeof EDITABLE_TERMS_STATUSES)[number];

/** An operator's newest edit of an entry's terms. A null field keeps the registry's value. */
export type TermsRevision = {
	registryId: string;
	status: string | null;
	restrictions: string[] | null;
	evidence: { kind: string; reference: string; date: string; note?: string | undefined }[] | null;
	attribution: string | null;
};

/** Whether an operator may edit this entry's terms: not the manual, sample or link-reader entries. */
export const isTermsEditable = (entry: JobSource) =>
	entry.kind !== "user-provided" && entry.kind !== "synthetic" && entry.kind !== "arbitrary-url";

export const EVIDENCE_KINDS = ["vendor-docs", "terms", "licence", "written-permission"] as const;

/**
 * The entry as it stands with an operator's edit applied (D-088). Only the fields the edit sets change, and only for
 * entries whose terms are editable; a stored status other than the editable ones is ignored.
 */
export function withTerms(entry: JobSource, terms: TermsRevision | null | undefined): JobSource {
	if (!terms || terms.registryId !== entry.id || !isTermsEditable(entry)) return entry;
	const status = (EDITABLE_TERMS_STATUSES as readonly string[]).includes(terms.status ?? "")
		? (terms.status as EditableTermsStatus)
		: entry.approval.status;
	return {
		...entry,
		approval: {
			...entry.approval,
			status,
			restrictions: terms.restrictions ?? entry.approval.restrictions,
			evidence: terms.evidence
				? terms.evidence
						.filter((item) => (EVIDENCE_KINDS as readonly string[]).includes(item.kind))
						.map((item) => ({
							kind: item.kind as (typeof EVIDENCE_KINDS)[number],
							reference: item.reference,
							date: item.date,
							...(item.note ? { note: item.note } : {}),
						}))
				: entry.approval.evidence,
		},
		...(terms.attribution !== null ? { attribution: terms.attribution } : {}),
	};
}

/**
 * Whether an operator may record an approval for this entry in the admin screen. Never for prohibited sources, never
 * for the user-supplied and synthetic entries (they need none), never for reading arbitrary links (D-003), and only
 * once an adapter exists. A licence-required source additionally needs a licence reference (`approvalProblem`).
 */
export function isApprovable(entry: JobSource): boolean {
	if (entry.kind === "user-provided" || entry.kind === "synthetic" || entry.kind === "arbitrary-url") return false;
	if (entry.approval.status === "prohibited" || entry.approval.status === "not-applicable") return false;
	return entry.technical.adapter === "available";
}

/** Why an approval for this entry would be refused, or null when it can be recorded. */
export function approvalProblem(
	entry: JobSource | undefined,
	input: { scope: string; licenceReference?: string | null | undefined },
): "unknown-source" | "not-approvable" | "scope-missing" | "licence-missing" | null {
	if (!entry) return "unknown-source";
	if (!isApprovable(entry)) return "not-approvable";
	if (input.scope.trim().length < 10) return "scope-missing";
	if (entry.approval.status === "licence-required" && !input.licenceReference?.trim()) return "licence-missing";
	return null;
}

export type FetchDecision =
	| { allowed: true }
	| { allowed: false; reason: "unknown-source" | "not-approved" | "no-adapter" | "operator-off" };

/**
 * Whether lol may fetch from a source. All three gates must pass: approval (the registry says permitted, or an
 * operator recorded an approval for an approvable entry), an adapter, and the operator switch. A prohibited source or
 * the arbitrary-link reader is never allowed by a stored approval. Manual entry is not a fetch and never comes here.
 */
export function canFetchFrom(
	id: string,
	operatorEnabled: boolean,
	stored: StoredApproval | null = null,
	terms: TermsRevision | null = null,
): FetchDecision {
	const registered = getJobSource(id);
	if (!registered) return { allowed: false, reason: "unknown-source" };
	// An operator's terms edit can make a source licence-required or prohibited, which closes it to a stored approval.
	const entry = withTerms(registered, terms);
	const approved =
		entry.approval.status === "permitted" ||
		(stored !== null &&
			stored.registryId === id &&
			isApprovable(entry) &&
			(entry.approval.status !== "licence-required" || Boolean(stored.licenceReference?.trim())));
	if (!approved) return { allowed: false, reason: "not-approved" };
	if (entry.technical.adapter !== "available") return { allowed: false, reason: "no-adapter" };
	if (!operatorEnabled) return { allowed: false, reason: "operator-off" };
	return { allowed: true };
}
