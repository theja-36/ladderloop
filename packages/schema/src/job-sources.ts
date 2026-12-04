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

export type FetchDecision =
	| { allowed: true }
	| { allowed: false; reason: "unknown-source" | "not-approved" | "no-adapter" | "operator-off" };

/**
 * Whether lol may fetch from a source. All three gates must pass, and a source that is not `permitted` can never be
 * fetched whatever the operator switch says. Manual entry is not a fetch and never goes through here.
 */
export function canFetchFrom(id: string, operatorEnabled: boolean): FetchDecision {
	const entry = getJobSource(id);
	if (!entry) return { allowed: false, reason: "unknown-source" };
	if (entry.approval.status !== "permitted") return { allowed: false, reason: "not-approved" };
	if (entry.technical.adapter !== "available") return { allowed: false, reason: "no-adapter" };
	if (!operatorEnabled) return { allowed: false, reason: "operator-off" };
	return { allowed: true };
}
