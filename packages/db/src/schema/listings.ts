import type {
	ApplicantCount,
	InternshipDetails,
	ListingQuery,
	ListingSalary,
	SponsorshipEvidence,
} from "@reactive-resume/schema/listings";
import { sql } from "drizzle-orm";
import * as pg from "drizzle-orm/pg-core";
import { generateId } from "@reactive-resume/utils/string";
import { application } from "./applications";
import { user } from "./auth";

const id = () =>
	pg
		.text("id")
		.primaryKey()
		.$defaultFn(() => generateId());

/**
 * One board to poll: an adapter plus its board token. Shared by every user, so N people following a board cost one
 * request per interval (docs/product-v2/architecture.md section 4). The `sample` adapter is the synthetic review source.
 */
export const jobSource = pg.pgTable(
	"job_source",
	{
		id: id(),
		adapter: pg.text("adapter").notNull(),
		boardToken: pg.text("board_token"),
		label: pg.text("label").notNull(),
		/** Matches an entry in the job-source registry; its approval decides whether this row may be fetched. */
		registryId: pg.text("registry_id").notNull(),
		isSample: pg.boolean("is_sample").notNull().default(false),
		pollIntervalSeconds: pg.integer("poll_interval_seconds").notNull().default(21_600),
		nextPollAt: pg.timestamp("next_poll_at", { withTimezone: true }),
		leaseUntil: pg.timestamp("lease_until", { withTimezone: true }),
		lastPolledAt: pg.timestamp("last_polled_at", { withTimezone: true }),
		lastStatus: pg.text("last_status").notNull().default("never"),
		consecutiveFailures: pg.integer("consecutive_failures").notNull().default(0),
		backoffUntil: pg.timestamp("backoff_until", { withTimezone: true }),
		pausedAt: pg.timestamp("paused_at", { withTimezone: true }),
		/** Validators from the last full read, sent back as If-None-Match / If-Modified-Since so an unchanged feed costs one small response. */
		etag: pg.text("etag"),
		lastModified: pg.text("last_modified"),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.uniqueIndex().on(t.adapter, t.boardToken), pg.index().on(t.nextPollAt)],
);

/**
 * An operator's recorded approval of one job-source registry entry (docs/decisions.md D-087). The registry in code
 * keeps the terms, restrictions and evidence; this row records that an admin read them and approved use, with what
 * scope, when, and (for licensed sources) the licence reference. Rows are never edited: revoking sets `revokedAt`,
 * and approving again adds a row, so the history stays. At most one active row per registry entry.
 */
export const jobSourceApproval = pg.pgTable(
	"job_source_approval",
	{
		id: id(),
		registryId: pg.text("registry_id").notNull(),
		/** What the approval covers: which data, how much, for what use. */
		scope: pg.text("scope").notNull(),
		/** The licence or written permission relied on, for sources that need one. */
		licenceReference: pg.text("licence_reference"),
		/** Anything else the approver wants on record (what they checked). */
		note: pg.text("note"),
		approvedBy: pg.text("approved_by").references(() => user.id, { onDelete: "set null" }),
		/** The approver's name when they approved, kept if the account is later deleted. */
		approvedByName: pg.text("approved_by_name").notNull(),
		approvedAt: pg.timestamp("approved_at", { withTimezone: true }).notNull().defaultNow(),
		revokedAt: pg.timestamp("revoked_at", { withTimezone: true }),
		revokedBy: pg.text("revoked_by").references(() => user.id, { onDelete: "set null" }),
	},
	(t) => [
		pg.index().on(t.registryId, t.approvedAt),
		pg.index().on(t.approvedBy),
		pg.index().on(t.revokedBy),
		pg
			.uniqueIndex("job_source_approval_active_unique")
			.on(t.registryId)
			.where(sql`${t.revokedAt} is null`),
	],
);

/**
 * An operator's edit of one registry entry's terms (docs/decisions.md D-088): its status, restrictions, evidence and
 * credit line, with why. The newest row per entry wins over the registry in code; rows are never edited, so the
 * history stays. A null field keeps the registry's value. "Permitted" is never set here: approval is its own record.
 */
export const jobSourceTerms = pg.pgTable(
	"job_source_terms",
	{
		id: id(),
		registryId: pg.text("registry_id").notNull(),
		/** unreviewed, licence-required or prohibited; null keeps the registry's status. */
		status: pg.text("status"),
		restrictions: pg.jsonb("restrictions").$type<string[]>(),
		evidence: pg
			.jsonb("evidence")
			.$type<{ kind: string; reference: string; date: string; note?: string | undefined }[]>(),
		attribution: pg.text("attribution"),
		/** Why the terms changed: what was read, or who said so. */
		note: pg.text("note").notNull(),
		editedBy: pg.text("edited_by").references(() => user.id, { onDelete: "set null" }),
		editedByName: pg.text("edited_by_name").notNull(),
		editedAt: pg.timestamp("edited_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.index().on(t.registryId, t.editedAt), pg.index().on(t.editedBy)],
);

/**
 * One attempt to read a source, kept for the last few runs per source so cost and throughput are measurable and a
 * quarantined or failing source can be explained. Never holds response bodies or error text from the vendor.
 */
export const jobSourceRun = pg.pgTable(
	"job_source_run",
	{
		id: id(),
		sourceId: pg
			.text("source_id")
			.notNull()
			.references(() => jobSource.id, { onDelete: "cascade" }),
		startedAt: pg.timestamp("started_at", { withTimezone: true }).notNull(),
		durationMs: pg.integer("duration_ms").notNull().default(0),
		/** ok, partial, unchanged (304), quarantined, error, skipped */
		outcome: pg.text("outcome").notNull(),
		/** Why it was quarantined or skipped; a short code, never vendor text. */
		reason: pg.text("reason"),
		httpStatus: pg.integer("http_status"),
		bytes: pg.integer("bytes"),
		/** Entries the vendor sent, and how many parsed into valid listings. */
		entries: pg.integer("entries"),
		parsed: pg.integer("parsed"),
		inserted: pg.integer("inserted").notNull().default(0),
		updated: pg.integer("updated").notNull().default(0),
		closed: pg.integer("closed").notNull().default(0),
	},
	(t) => [pg.index().on(t.sourceId, t.startedAt)],
);

/** A listing as one source last reported it. Unknown fields are null. */
export const jobListing = pg.pgTable(
	"job_listing",
	{
		id: id(),
		sourceId: pg
			.text("source_id")
			.notNull()
			.references(() => jobSource.id, { onDelete: "cascade" }),
		externalId: pg.text("external_id").notNull(),
		/** norm(company)|norm(title)|country|city; listings that share it are grouped on screen, never merged. */
		dedupeKey: pg.text("dedupe_key").notNull(),
		title: pg.text("title").notNull(),
		company: pg.text("company").notNull(),
		kind: pg.text("kind").notNull().default("job"),
		country: pg.text("country"),
		city: pg.text("city"),
		locations: pg.jsonb("locations").notNull().$type<string[]>().default([]),
		arrangement: pg.text("arrangement"),
		employmentType: pg.text("employment_type"),
		team: pg.text("team"),
		description: pg.text("description").notNull().default(""),
		skills: pg.jsonb("skills").notNull().$type<string[]>().default([]),
		salary: pg.jsonb("salary").$type<ListingSalary>(),
		postedAt: pg.timestamp("posted_at", { withTimezone: true }),
		deadline: pg.date("deadline"),
		/** The source's own expiry (Himalayas): the listing is closed when it passes. */
		expiresAt: pg.timestamp("expires_at", { withTimezone: true }),
		internship: pg.jsonb("internship").$type<InternshipDetails>(),
		listingUrl: pg.text("listing_url").notNull(),
		applyUrl: pg.text("apply_url"),
		sponsorship: pg.jsonb("sponsorship").notNull().$type<SponsorshipEvidence[]>().default([]),
		applicantCount: pg.jsonb("applicant_count").$type<ApplicantCount>(),
		status: pg.text("status").notNull().default("open"),
		isSample: pg.boolean("is_sample").notNull().default(false),
		contentHash: pg.text("content_hash").notNull(),
		firstSeenAt: pg.timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
		lastSeenAt: pg.timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
		lastCheckedAt: pg.timestamp("last_checked_at", { withTimezone: true }).notNull().defaultNow(),
		closedAt: pg.timestamp("closed_at", { withTimezone: true }),
		/** Consecutive complete polls that did not include it. Three close it. */
		missingPolls: pg.integer("missing_polls").notNull().default(0),
	},
	(t) => [
		pg.uniqueIndex().on(t.sourceId, t.externalId),
		pg.index().on(t.status, t.isSample, t.firstSeenAt),
		pg.index().on(t.status, t.expiresAt),
		pg.index().on(t.dedupeKey),
		pg.index().on(t.country),
	],
);

/** A person's private relation to a listing. */
export const jobListingState = pg.pgTable(
	"job_listing_state",
	{
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		listingId: pg
			.text("listing_id")
			.notNull()
			.references(() => jobListing.id, { onDelete: "cascade" }),
		state: pg.text("state").notNull(),
		/** Why a listing was set aside. Private to the person; used only to explain and tune their own view. */
		reason: pg.text("reason"),
		applicationId: pg.text("application_id").references(() => application.id, { onDelete: "set null" }),
		changedAt: pg.timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [
		pg.primaryKey({ columns: [t.userId, t.listingId] }),
		pg.index().on(t.listingId),
		pg.index().on(t.applicationId),
	],
);

export const savedSearch = pg.pgTable(
	"saved_search",
	{
		id: id(),
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: pg.text("name").notNull(),
		query: pg.jsonb("query").notNull().$type<ListingQuery>(),
		/** `off`, `instant` (alert after each poll), `daily` or `weekly` (digest). */
		notify: pg.text("notify").notNull().default("off"),
		/** When `instant` was chosen: listings first seen before this never alert, so turning it on does not flood. */
		instantSince: pg.timestamp("instant_since", { withTimezone: true }),
		pausedAt: pg.timestamp("paused_at", { withTimezone: true }),
		lastRunAt: pg.timestamp("last_run_at", { withTimezone: true }),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.index().on(t.userId)],
);

/** An employer a person follows (their new roles surface first) or hides (never shown unless they ask). Private. */
export const employerPreference = pg.pgTable(
	"employer_preference",
	{
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		employerNorm: pg.text("employer_norm").notNull(),
		label: pg.text("label").notNull(),
		kind: pg.text("kind").notNull(),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.primaryKey({ columns: [t.userId, t.employerNorm] })],
);

/** Per-user bookkeeping for "new since you last visited". */
export const discoverVisit = pg.pgTable("discover_visit", {
	userId: pg
		.text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	lastVisitAt: pg.timestamp("last_visit_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One import of a sponsor register by an operator, from the admin screen or the command line: what was read and what
 * changed. Counts only; never a row's content beyond the published organisation names already in the register.
 */
export const sponsorRegisterImport = pg.pgTable(
	"sponsor_register_import",
	{
		id: id(),
		market: pg.text("market").notNull(),
		registerName: pg.text("register_name").notNull(),
		batchId: pg.text("batch_id").notNull(),
		fileName: pg.text("file_name"),
		sourceUrl: pg.text("source_url").notNull(),
		registerDate: pg.date("register_date"),
		rowsRead: pg.integer("rows_read").notNull(),
		imported: pg.integer("imported").notNull(),
		rejected: pg.integer("rejected").notNull(),
		skipped: pg.integer("skipped").notNull(),
		duplicates: pg.integer("duplicates").notNull(),
		replaced: pg.integer("replaced").notNull(),
		importedBy: pg.text("imported_by").references(() => user.id, { onDelete: "set null" }),
		importedByName: pg.text("imported_by_name").notNull(),
		importedAt: pg.timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.index().on(t.market, t.importedAt), pg.index().on(t.importedBy)],
);

/**
 * An employer on an official sponsor register. Evidence about the employer, never about a role or a person. One row per
 * register line (an employer holds one line per route). `market` is the ISO country the register covers, so a second
 * register (US DOL disclosures, Canada LMIA, Australia accredited sponsors) is another importer writing the same table
 * with its own market; `importBatchId` identifies the import that wrote a line, and an import replaces the previous
 * batch of the same market and register name as one transaction.
 */
export const sponsorRegisterEntry = pg.pgTable(
	"sponsor_register_entry",
	{
		id: id(),
		market: pg.text("market").notNull(),
		registerName: pg.text("register_name").notNull(),
		organisation: pg.text("organisation").notNull(),
		organisationNorm: pg.text("organisation_norm").notNull(),
		/** Words sorted, without "the" and "and"; empty under two words. The key of the token-set match. */
		organisationTokenKey: pg.text("organisation_token_key").notNull().default(""),
		/** The normalised name without spaces; empty under six characters. The key of the compact match. */
		organisationCompactKey: pg.text("organisation_compact_key").notNull().default(""),
		town: pg.text("town"),
		county: pg.text("county"),
		/** The licence type as published, e.g. `Worker`, `Temporary Worker`. */
		licenceType: pg.text("licence_type"),
		route: pg.text("route"),
		rating: pg.text("rating"),
		sourceUrl: pg.text("source_url").notNull(),
		registerDate: pg.date("register_date"),
		importBatchId: pg.text("import_batch_id"),
		importedAt: pg.timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [
		pg.index().on(t.market, t.organisationNorm),
		pg.index().on(t.market, t.organisationTokenKey),
		pg.index().on(t.market, t.organisationCompactKey),
		pg.index().on(t.importBatchId),
	],
);

/**
 * A listing a person was already alerted about, so one listing alerts a person once however many saved searches match
 * it and however many polls see it.
 */
export const listingAlert = pg.pgTable(
	"listing_alert",
	{
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		listingId: pg
			.text("listing_id")
			.notNull()
			.references(() => jobListing.id, { onDelete: "cascade" }),
		searchId: pg.text("search_id"),
		/** The run that recorded it; one run sends at most one message per person. */
		batchKey: pg.text("batch_key").notNull(),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [
		pg.primaryKey({ columns: [t.userId, t.listingId] }),
		pg.index().on(t.listingId),
		pg.index().on(t.userId, t.createdAt),
	],
);

/**
 * Whether a person asked for saved-search digests by email. Off until they turn it on, and turned off again by the
 * unsubscribe link or by them. The email address itself is the account's, so there is nothing to store here.
 */
export const listingEmailPreference = pg.pgTable("listing_email_preference", {
	userId: pg
		.text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	enabled: pg.boolean("enabled").notNull().default(false),
	enabledAt: pg.timestamp("enabled_at", { withTimezone: true }),
	disabledAt: pg.timestamp("disabled_at", { withTimezone: true }),
	/** `user` (settings), `unsubscribe-link` (one click from an email) or `unverified-email`. */
	disabledReason: pg.text("disabled_reason"),
});

/**
 * One digest email per person per day. The unique key is what stops a retried tick or a second worker from sending it
 * twice. The rendered message is kept only while it still has to be delivered, then cleared.
 */
export const listingEmailDelivery = pg.pgTable(
	"listing_email_delivery",
	{
		id: id(),
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		key: pg.text("key").notNull(),
		/** `pending`, `sent`, `skipped` (no transport or not allowed) or `gave-up` after repeated failures. */
		status: pg.text("status").notNull().default("pending"),
		/** `outbox` or `smtp`: where the message went. Null until a transport was chosen. */
		transport: pg.text("transport"),
		listingCount: pg.integer("listing_count").notNull(),
		attempts: pg.integer("attempts").notNull().default(0),
		attemptedAt: pg.timestamp("attempted_at", { withTimezone: true }),
		sentAt: pg.timestamp("sent_at", { withTimezone: true }),
		reason: pg.text("reason"),
		message: pg.jsonb("message").$type<{ subject: string; text: string; html: string; unsubscribeUrl: string }>(),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.uniqueIndex().on(t.userId, t.key), pg.index().on(t.status, t.attemptedAt)],
);
