import type {
	AutopilotAutoSend,
	AutopilotExclusion,
	AutopilotFollowUp,
	AutopilotProposal,
	AutopilotQuestion,
	AutopilotQuietHours,
	AutopilotWhy,
} from "@reactive-resume/schema/autopilot";
import * as pg from "drizzle-orm/pg-core";

type AutopilotScores = { match: number; matchBefore: number; format: number; added: string[]; toAsk: string[] };
import { generateId } from "@reactive-resume/utils/string";
import { application } from "./applications";
import { user } from "./auth";
import { jobListing } from "./listings";

/**
 * A person's autopilot choices (docs/decisions.md D-077, D-082). One row per person, created when they first save a
 * setting. Autopilot is off until `enabled` is set by the person; `pausedAt` is the kill switch and wins over
 * everything. It only ever prepares applications for review; it submits nothing.
 */
export const autopilotSettings = pg.pgTable("autopilot_settings", {
	userId: pg
		.text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	enabled: pg.boolean("enabled").notNull().default(false),
	/** When it was last turned on: listings first seen before this are never prepared. */
	enabledAt: pg.timestamp("enabled_at", { withTimezone: true }),
	/** The kill switch. Set means nothing is prepared and nothing is notified. */
	pausedAt: pg.timestamp("paused_at", { withTimezone: true }),
	maxPerDay: pg.integer("max_per_day").notNull().default(10),
	/** `any`, `good` or `strong`: how much of a person's criteria a listing must meet (see autopilot/strength.ts). */
	minStrength: pg.text("min_strength").notNull().default("good"),
	kinds: pg.jsonb("kinds").notNull().$type<string[]>().default(["full-time", "part-time", "internship", "contract"]),
	/** ISO countries; empty means whatever the person's saved searches allow. */
	countries: pg.jsonb("countries").notNull().$type<string[]>().default([]),
	onlySponsorRegister: pg.boolean("only_sponsor_register").notNull().default(false),
	quietHours: pg
		.jsonb("quiet_hours")
		.notNull()
		.$type<AutopilotQuietHours>()
		.default({ enabled: false, start: "22:00", end: "07:00", timezone: "UTC" }),
	/** Employers the person rejected with "exclude this employer". Private to them. */
	excludedEmployers: pg.jsonb("excluded_employers").notNull().$type<AutopilotExclusion[]>().default([]),
	template: pg.text("template"),
	/** D-084. Never sends while `consentAt` is unset. */
	autoSend: pg
		.jsonb("auto_send")
		.notNull()
		.$type<AutopilotAutoSend>()
		.default({ enabled: false, minMatch: 70, minFormat: 85, copyToMe: true, consentAt: null }),
	/** D-085. */
	followUp: pg
		.jsonb("follow_up")
		.notNull()
		.$type<AutopilotFollowUp>()
		.default({ enabled: false, afterDays: 7, consentAt: null }),
	linkedinWeekly: pg.boolean("linkedin_weekly").notNull().default(false),
	lastLinkedinNoticeAt: pg.timestamp("last_linkedin_notice_at", { withTimezone: true }),
	lastRunAt: pg.timestamp("last_run_at", { withTimezone: true }),
	lastManualRunAt: pg.timestamp("last_manual_run_at", { withTimezone: true }),
	createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	updatedAt: pg
		.timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date()),
});

/**
 * One application autopilot prepared. The unique (person, listing) key is what stops a retried run, a second worker or
 * a re-poll preparing the same listing twice. It records why the listing was chosen, what was drafted (as proposals
 * that wait for the person) and what only the person can answer.
 */
export const autopilotItem = pg.pgTable(
	"autopilot_item",
	{
		id: pg
			.text("id")
			.primaryKey()
			.$defaultFn(() => generateId()),
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		listingId: pg
			.text("listing_id")
			.notNull()
			.references(() => jobListing.id, { onDelete: "cascade" }),
		applicationId: pg.text("application_id").references(() => application.id, { onDelete: "set null" }),
		/** `ready`, `needs-input` or `dismissed`. */
		state: pg.text("state").notNull(),
		/** `local` (no AI provider, or the allowance was used) or `ai`. */
		engine: pg.text("engine").notNull().default("local"),
		/** Shown as "Prepared because ...". */
		why: pg.jsonb("why").notNull().$type<AutopilotWhy>(),
		proposals: pg.jsonb("proposals").notNull().$type<AutopilotProposal[]>().default([]),
		questions: pg.jsonb("questions").notNull().$type<AutopilotQuestion[]>().default([]),
		/** A plain sentence about how this was prepared, e.g. that no AI provider was used. */
		note: pg.text("note"),
		scores: pg.jsonb("scores").$type<AutopilotScores>(),
		notSentBecause: pg.text("not_sent_because"),
		dismissReason: pg.text("dismiss_reason"),
		dismissedAt: pg.timestamp("dismissed_at", { withTimezone: true }),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
		updatedAt: pg
			.timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date()),
	},
	(t) => [
		pg.uniqueIndex().on(t.userId, t.listingId),
		pg.index().on(t.userId, t.state, t.createdAt),
		pg.index().on(t.applicationId),
		pg.index().on(t.listingId),
	],
);

/**
 * An application autopilot sent by email (D-084), with its follow-up (D-085) and the first reply (D-086). The exact
 * payload's hash is kept so what was sent can be shown and checked later; the message itself lives in the person's
 * own mailbox.
 */
export const autopilotSend = pg.pgTable(
	"autopilot_send",
	{
		id: pg
			.text("id")
			.primaryKey()
			.$defaultFn(() => generateId()),
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		itemId: pg
			.text("item_id")
			.notNull()
			.references(() => autopilotItem.id, { onDelete: "cascade" }),
		applicationId: pg.text("application_id").references(() => application.id, { onDelete: "set null" }),
		/** The employer's application address. */
		toAddress: pg.text("to_address").notNull(),
		subject: pg.text("subject").notNull(),
		payloadHash: pg.text("payload_hash").notNull(),
		resumeId: pg.text("resume_id"),
		messageId: pg.text("message_id"),
		threadId: pg.text("thread_id"),
		sentAt: pg.timestamp("sent_at", { withTimezone: true }).notNull(),
		followUpAt: pg.timestamp("follow_up_at", { withTimezone: true }),
		replyAt: pg.timestamp("reply_at", { withTimezone: true }),
		/** Set when the person said stop, or a reply or rejection arrived: no follow-up after this. */
		stoppedAt: pg.timestamp("stopped_at", { withTimezone: true }),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.uniqueIndex().on(t.itemId), pg.index().on(t.userId, t.sentAt), pg.index().on(t.applicationId)],
);
