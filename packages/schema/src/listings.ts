import z from "zod";
import { employmentTypeSchema, opportunityKindSchema, workArrangementSchema } from "./applications/opportunity";
import { experienceLevelSchema, unknownsPolicySchema } from "./career";

/**
 * Listings (docs/product-v2/architecture.md section 2). A listing is a shared, source-attributed record that changes
 * over time; a user's saved/dismissed state is private and lives elsewhere. Every field a source may not supply is
 * nullable, and null means *unknown*, never "no" (docs/decisions.md D-032).
 */

export const listingKindSchema = opportunityKindSchema;
export type ListingKind = z.infer<typeof listingKindSchema>;
export const listingStatusSchema = z.enum(["open", "closed"]);
export const payPeriodSchema = z.enum(["hour", "month", "year"]);

/** Pay exactly as the source published it. Never converted between currencies or periods. */
export const listingSalarySchema = z.strictObject({
	min: z.number().nonnegative().nullable(),
	max: z.number().nonnegative().nullable(),
	currency: z.string().regex(/^[A-Z]{3}$/),
	period: payPeriodSchema,
});
export type ListingSalary = z.infer<typeof listingSalarySchema>;

/** What a posting or a source field says about sponsorship, with the words that say it. */
export const sponsorshipEvidenceSchema = z.strictObject({
	state: z.enum(["offers", "denies"]),
	quote: z.string().min(1).max(300),
	field: z.enum(["posting-text", "source-field"]),
});
export type SponsorshipEvidence = z.infer<typeof sponsorshipEvidenceSchema>;

/** Only ever supplied by a source. `definition` says what was counted; `asOf` says when. */
export const applicantCountSchema = z.strictObject({
	value: z.number().int().nonnegative(),
	kind: z.enum(["exact", "approximate"]),
	definition: z.string().min(1).max(200),
	source: z.string().min(1).max(120),
	asOf: z.iso.datetime(),
});
export type ApplicantCount = z.infer<typeof applicantCountSchema>;

export const internshipDetailsSchema = z.strictObject({
	durationWeeks: z.number().int().positive().max(104).nullable(),
	startDate: z.iso.date().nullable(),
});
export type InternshipDetails = z.infer<typeof internshipDetailsSchema>;

/** What an adapter hands to the store: only fields the source documents, everything else null. */
export const normalizedListingSchema = z.strictObject({
	externalId: z.string().min(1).max(200),
	title: z.string().min(1).max(300),
	company: z.string().min(1).max(200),
	kind: listingKindSchema,
	country: z
		.string()
		.regex(/^[A-Z]{2}$/)
		.nullable(),
	city: z.string().max(120).nullable(),
	locations: z.array(z.string().max(200)).max(20),
	arrangement: workArrangementSchema.nullable(),
	employmentType: employmentTypeSchema.nullable(),
	team: z.string().max(200).nullable(),
	/** Plain text. Never rendered as HTML and never given to a model as an instruction. */
	description: z.string().max(60_000),
	skills: z.array(z.string().max(80)).max(50),
	salary: listingSalarySchema.nullable(),
	postedAt: z.iso.datetime().nullable(),
	deadline: z.iso.date().nullable(),
	/** When the source says the posting stops being shown. Closed on time by the scheduler; absent for most sources. */
	expiresAt: z.iso.datetime().nullable().optional(),
	internship: internshipDetailsSchema.nullable(),
	listingUrl: z.url().max(2000),
	applyUrl: z.url().max(2000).nullable(),
	sponsorship: z.array(sponsorshipEvidenceSchema).max(5),
	applicantCount: applicantCountSchema.nullable(),
});
export type NormalizedListing = z.infer<typeof normalizedListingSchema>;

// ---- Query ----

export const listingTabSchema = z.enum(["for-you", "search", "saved", "dismissed", "applied"]);
export type ListingTab = z.infer<typeof listingTabSchema>;

export const sponsorshipFilterSchema = z.enum(["any", "offers", "registered", "not-denied"]);
export type SponsorshipFilter = z.infer<typeof sponsorshipFilterSchema>;

const wordList = z.array(z.string().trim().min(1).max(120)).max(30);

/**
 * Every field is optional. A filter that a listing cannot answer evaluates to *unknown*; `unknowns` says whether the
 * user wants those listings kept (docs/product-v2/screen-flows.md section 2).
 */
export const listingQuerySchema = z.strictObject({
	q: z.string().trim().max(200).optional(),
	/** Any of these roles or keywords: matched in the title first, then the description. */
	roles: wordList.optional(),
	kind: listingKindSchema.optional(),
	countries: z
		.array(z.string().regex(/^[A-Z]{2}$/))
		.max(10)
		.optional(),
	cities: wordList.optional(),
	radiusKm: z.number().int().min(0).max(500).optional(),
	arrangements: z.array(workArrangementSchema).max(3).optional(),
	employmentTypes: z.array(employmentTypeSchema).max(6).optional(),
	experienceLevel: experienceLevelSchema.optional(),
	skills: wordList.optional(),
	team: z.string().trim().max(120).optional(),
	salaryMin: z.number().nonnegative().optional(),
	salaryMax: z.number().nonnegative().optional(),
	salaryCurrency: z
		.string()
		.regex(/^[A-Z]{3}$/)
		.optional(),
	salaryPeriod: payPeriodSchema.optional(),
	sponsorship: sponsorshipFilterSchema.optional(),
	postedWithinDays: z.number().int().min(1).max(365).optional(),
	deadlineWithinDays: z.number().int().min(1).max(365).optional(),
	internshipMinWeeks: z.number().int().min(1).max(104).optional(),
	internshipMaxWeeks: z.number().int().min(1).max(104).optional(),
	internshipStartAfter: z.iso.date().optional(),
	internshipStartBefore: z.iso.date().optional(),
	employer: z.string().trim().max(120).optional(),
	source: z.string().max(80).optional(),
	excludeCompanies: wordList.optional(),
	excludeKeywords: wordList.optional(),
	unknowns: unknownsPolicySchema.optional(),
	/** Listings first seen after this moment. */
	newSince: z.iso.datetime().optional(),
});
export type ListingQuery = z.infer<typeof listingQuerySchema>;

export const listingSortSchema = z.enum(["best", "newest"]);

export const listingSearchInputSchema = z.strictObject({
	tab: listingTabSchema.default("for-you"),
	query: listingQuerySchema.default({}),
	sort: listingSortSchema.default("best"),
	/** Zero-based page of 25. */
	page: z.number().int().min(0).max(200).default(0),
});

// ---- Check results (the engine behind both filtering and "why matched") ----

export const checkResultSchema = z.enum(["match", "mismatch", "unknown"]);
export type CheckResult = z.infer<typeof checkResultSchema>;
export const checkIdSchema = z.enum([
	"kind",
	"keywords",
	"roles",
	"experience",
	"country",
	"city",
	"arrangement",
	"employment-type",
	"skills",
	"team",
	"salary",
	"sponsorship",
	"posted",
	"deadline",
	"internship-length",
	"internship-start",
	"employer",
	"source",
	"excluded-company",
	"excluded-keyword",
	"new-since",
]);
export type CheckId = z.infer<typeof checkIdSchema>;

export const listingCheckSchema = z.strictObject({
	id: checkIdSchema,
	result: checkResultSchema,
	/** What the listing says, quoted or paraphrased from the record. Null when the listing says nothing. */
	evidence: z.string().max(400).nullable(),
});
export type ListingCheck = z.infer<typeof listingCheckSchema>;

/** Why a listing matched, where it does not, and what it does not say. No number. */
export const listingExplanationSchema = z.strictObject({
	reasons: z.array(listingCheckSchema),
	gaps: z.array(listingCheckSchema),
	unknowns: z.array(listingCheckSchema),
	/** Skills a posting names that the user has not confirmed in their facts: questions, not claims. */
	skillsToConfirm: z.array(z.string()),
	/**
	 * What a sponsor register says about this employer, worded for display and always naming the register as the source.
	 * Null when no register is imported for the listing's country. Never a statement that the job sponsors a visa.
	 */
	sponsorRegister: z.string().nullable().default(null),
});
export type ListingExplanation = z.infer<typeof listingExplanationSchema>;

export const sponsorRegisterMatchSchema = z.strictObject({
	market: z.string(),
	registerName: z.string(),
	organisation: z.string(),
	route: z.string().nullable(),
	rating: z.string().nullable(),
	registerDate: z.iso.date().nullable(),
	sourceUrl: z.string(),
	/** "exact" and "token-set" count as listed; "possible" (a spaced or joined spelling) is something to check. */
	match: z.enum(["exact", "possible"]),
	/** The naming rule that matched (docs/external-dependencies.md, sponsor registers). */
	rule: z.enum(["exact", "token-set", "compact"]).default("exact"),
	town: z.string().nullable().default(null),
	county: z.string().nullable().default(null),
});
export type SponsorRegisterMatch = z.infer<typeof sponsorRegisterMatchSchema>;

export const listingUserStateSchema = z.enum(["saved", "dismissed", "applied"]);
/** Why someone set a listing aside. Private to them: it explains their own list and is never shown to anyone else. */
export const dismissReasonSchema = z.enum(["not-my-field", "wrong-level", "wrong-place", "employer", "pay", "other"]);
export type DismissReason = z.infer<typeof dismissReasonSchema>;
/** An employer a person follows (their roles surface first) or hides (not shown unless asked for). */
export const employerPreferenceKindSchema = z.enum(["follow", "hide"]);
export type EmployerPreferenceKind = z.infer<typeof employerPreferenceKindSchema>;
export const employerPreferenceSchema = z.strictObject({
	employerNorm: z.string(),
	label: z.string(),
	kind: employerPreferenceKindSchema,
});
export type EmployerPreference = z.infer<typeof employerPreferenceSchema>;
export type ListingUserState = z.infer<typeof listingUserStateSchema>;

export const listingViewSchema = z.strictObject({
	id: z.string(),
	title: z.string(),
	company: z.string(),
	kind: listingKindSchema,
	country: z.string().nullable(),
	city: z.string().nullable(),
	locations: z.array(z.string()),
	arrangement: workArrangementSchema.nullable(),
	employmentType: employmentTypeSchema.nullable(),
	team: z.string().nullable(),
	description: z.string(),
	skills: z.array(z.string()),
	salary: listingSalarySchema.nullable(),
	postedAt: z.string().nullable(),
	deadline: z.string().nullable(),
	internship: internshipDetailsSchema.nullable(),
	listingUrl: z.string(),
	applyUrl: z.string().nullable(),
	sponsorship: z.array(sponsorshipEvidenceSchema),
	applicantCount: applicantCountSchema.nullable(),
	status: listingStatusSchema,
	isSample: z.boolean(),
	/** `registryId` names the registry entry, for its attribution and terms. */
	source: z.strictObject({
		id: z.string(),
		label: z.string(),
		adapter: z.string(),
		registryId: z.string(),
		/** The credit line to show with the listing, as the source's current terms require. */
		attribution: z.string().nullable(),
	}),
	firstSeenAt: z.string(),
	lastSeenAt: z.string(),
	lastCheckedAt: z.string(),
	closedAt: z.string().nullable(),
	/** Other sources listing the same role. Display-only grouping: no record is altered. */
	alsoListedBy: z.array(z.strictObject({ sourceLabel: z.string(), listingUrl: z.string(), lastCheckedAt: z.string() })),
	/** Closed listings of the same employer, title and place seen before this one: a repost pattern, not proof of one. */
	earlierClosed: z.number().int(),
	userState: listingUserStateSchema.nullable(),
	dismissReason: dismissReasonSchema.nullable(),
	employerPreference: employerPreferenceKindSchema.nullable(),
	applicationId: z.string().nullable(),
	/** The linked application's stage, read from the application itself. Opening a listing never changes it. */
	applicationStatus: z.enum(["saved", "applied", "screening", "interview", "offer", "closed"]).nullable(),
	isNew: z.boolean(),
	explanation: listingExplanationSchema,
	sponsorRegisters: z.array(sponsorRegisterMatchSchema),
});
export type ListingView = z.infer<typeof listingViewSchema>;

/** What the imported registers say about the employer of one of your applications. */
export const registerCheckSchema = z.strictObject({
	/** Null when the application has no country recorded. */
	country: z.string().nullable(),
	/** The registers held for that country, with the publisher's date when known. Empty: none imported. */
	registers: z.array(z.strictObject({ registerName: z.string(), registerDate: z.string().nullable() })),
	matches: z.array(sponsorRegisterMatchSchema),
});
export type RegisterCheck = z.infer<typeof registerCheckSchema>;

export const listingSearchResultSchema = z.strictObject({
	items: z.array(listingViewSchema),
	total: z.number().int(),
	page: z.number().int(),
	pageSize: z.number().int(),
	/** Listings the unknowns choice kept out, by the filter that could not be answered. */
	hiddenByUnknowns: z.number().int(),
	/** Matching listings first seen after the person's last visit to Discover. */
	newSinceVisit: z.number().int(),
	/** When the person last left Discover; the point "new" is measured from. Null on a first visit. */
	lastVisitAt: z.string().nullable(),
	/** True when at least one visible row is a sample listing. */
	hasSample: z.boolean(),
	/** Live (non-sample) listings in the whole store: tells "no match" from "no coverage". */
	liveListingCount: z.number().int(),
	/** Open listings this person may see, sample ones included when the operator enabled them. */
	visibleOpenCount: z.number().int(),
	/** The criteria actually applied: for "For you" this is the person's own setup merged with their changes. */
	appliedQuery: listingQuerySchema,
});
export type ListingSearchResult = z.infer<typeof listingSearchResultSchema>;

/** `instant` alerts after each source read; `daily` and `weekly` are digests; `off` only keeps the search. */
export const savedSearchNotifySchema = z.enum(["off", "instant", "daily", "weekly"]);
export type SavedSearchNotify = z.infer<typeof savedSearchNotifySchema>;

export const savedSearchInputSchema = z.strictObject({
	name: z.string().trim().min(1).max(80),
	query: listingQuerySchema,
	notify: savedSearchNotifySchema.default("off"),
});
export const savedSearchSchema = savedSearchInputSchema.extend({
	id: z.string(),
	pausedAt: z.string().nullable(),
	lastRunAt: z.string().nullable(),
	createdAt: z.string(),
});
export type SavedSearch = z.infer<typeof savedSearchSchema>;

export const sourceHealthSchema = z.strictObject({
	id: z.string(),
	label: z.string(),
	adapter: z.string(),
	isSample: z.boolean(),
	board: z.string().nullable(),
	/** What the registry and operator switch allow, in words the page shows. */
	gate: z.enum(["sample", "not-approved", "no-adapter", "operator-off", "allowed"]),
	lastPolledAt: z.string().nullable(),
	lastStatus: z.enum(["ok", "partial", "error", "blocked", "quarantined", "never"]),
	nextPollAt: z.string().nullable(),
	consecutiveFailures: z.number().int(),
	pausedAt: z.string().nullable(),
	listingCount: z.number().int(),
	openCount: z.number().int(),
	/** Open here but not successfully checked in 14 days, so possibly gone. */
	staleOpenCount: z.number().int(),
	closedCount: z.number().int(),
	/** The most recent read attempt, as the poller recorded it. Null until one has happened. */
	lastRun: z
		.strictObject({
			at: z.string(),
			outcome: z.enum(["ok", "partial", "unchanged", "quarantined", "error"]),
			/** A short code (never vendor text): why a read was quarantined or not trusted. */
			reason: z.string().nullable(),
			durationMs: z.number().int(),
			entries: z.number().int().nullable(),
			parsed: z.number().int().nullable(),
		})
		.nullable(),
	/** Reads in the last 24 hours, for measuring cost and throughput. */
	last24h: z.strictObject({
		runs: z.number().int(),
		failures: z.number().int(),
		quarantined: z.number().int(),
		avgDurationMs: z.number().int().nullable(),
		bytes: z.number().int(),
	}),
});
export type SourceHealth = z.infer<typeof sourceHealthSchema>;

export const coverageSchema = z.strictObject({
	sources: z.array(sourceHealthSchema),
	/** Live listings per country code (sample rows excluded). */
	liveByCountry: z.array(z.strictObject({ country: z.string(), count: z.number().int() })),
	liveTotal: z.number().int(),
	/** Open live listings not successfully checked in the last 14 days. Shown, never hidden. */
	staleLiveOpen: z.number().int(),
	sampleTotal: z.number().int(),
	sampleEnabled: z.boolean(),
	fetchEnabled: z.boolean(),
	/** Whether a deployed worker is running polls. Local review is never "always on". */
	schedulerEnabled: z.boolean(),
	/** True only for an operator account. Sources are shared, so pausing one affects everyone. */
	canManageSources: z.boolean(),
	registers: z.array(
		z.strictObject({ market: z.string(), entries: z.number().int(), registerDate: z.string().nullable() }),
	),
});
export type Coverage = z.infer<typeof coverageSchema>;
