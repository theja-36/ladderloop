// Product-v3 and v4 records. Every row belongs to one account and is removed with it.
import type { PacketSelection } from "@reactive-resume/schema/applications/autofill";
import type { AssistantActivity, AssistantPolicy } from "@reactive-resume/schema/assistant-access";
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
const owner = () =>
	pg
		.text("user_id")
		.notNull()
		.references(() => user.id, { onDelete: "cascade" });
const at = (name: string) => pg.timestamp(name, { withTimezone: true });
const created = () => at("created_at").notNull().defaultNow();
const updated = () =>
	at("updated_at")
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date());

/** A person's private note and own labels for an employer, keyed by its normalised name. */
export const employerNote = pg.pgTable(
	"employer_note",
	{
		userId: owner(),
		employerNorm: pg.text("employer_norm").notNull(),
		label: pg.text("label").notNull(),
		note: pg.text("note").notNull().default(""),
		/** The person's own label. No source states a company's stage or size (D-055). */
		isStartup: pg.boolean("is_startup").notNull().default(false),
		updatedAt: updated(),
	},
	(t) => [pg.primaryKey({ columns: [t.userId, t.employerNorm] })],
);

/**
 * A possible status change noticed in a message the person pasted. The message body is never stored: only the matched
 * sentence, the sender's domain and the subject (docs/product-v3/email-status-design.md).
 */
export const statusSignal = pg.pgTable(
	"status_signal",
	{
		id: id(),
		userId: owner(),
		applicationId: pg.text("application_id").references(() => application.id, { onDelete: "set null" }),
		suggestedStatus: pg.text("suggested_status").notNull(),
		evidence: pg.text("evidence").notNull(),
		senderDomain: pg.text("sender_domain"),
		subject: pg.text("subject"),
		state: pg.text("state").notNull().default("pending"),
		appliedStatus: pg.text("applied_status"),
		createdAt: created(),
		decidedAt: at("decided_at"),
	},
	(t) => [pg.index().on(t.userId, t.state, t.createdAt), pg.index().on(t.applicationId)],
);

/**
 * Someone in the person's own contact book. Only what they typed is kept. An address is needed only to draft an email,
 * and is theirs to confirm; lol never looks one up.
 */
export const outreachContact = pg.pgTable(
	"outreach_contact",
	{
		id: id(),
		userId: owner(),
		name: pg.text("name").notNull(),
		role: pg.text("role").notNull().default(""),
		company: pg.text("company").notNull(),
		email: pg.text("email"),
		/** Where the person got the address, in their words. */
		emailSource: pg.text("email_source").notNull().default(""),
		confirmedAt: at("confirmed_at"),
		relationship: pg.text("relationship").notNull().default("other"),
		/** The person's own record of where a referral request stands. */
		referral: pg.text("referral").notNull().default("none"),
		nextFollowUpOn: pg.date("next_follow_up_on", { mode: "string" }),
		note: pg.text("note").notNull().default(""),
		profileUrl: pg.text("profile_url").notNull().default(""),
		repliedAt: at("replied_at"),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [pg.index().on(t.userId), pg.uniqueIndex().on(t.userId, t.email)],
);

export const outreachDraft = pg.pgTable(
	"outreach_draft",
	{
		id: id(),
		userId: owner(),
		contactId: pg
			.text("contact_id")
			.notNull()
			.references(() => outreachContact.id, { onDelete: "cascade" }),
		applicationId: pg.text("application_id").references(() => application.id, { onDelete: "set null" }),
		subject: pg.text("subject").notNull(),
		body: pg.text("body").notNull(),
		/** Approval of one exact payload; any edit clears both. */
		approvedAt: at("approved_at"),
		approvedHash: pg.text("approved_hash"),
		/** Recorded by the person after sending it themselves. lol has no way to send. */
		sentAt: at("sent_at"),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [pg.index().on(t.userId, t.contactId), pg.index().on(t.contactId), pg.index().on(t.applicationId)],
);

/** Approval history, so the daily limit survives deleting a draft. */
export const outreachApproval = pg.pgTable(
	"outreach_approval",
	{ id: id(), userId: owner(), createdAt: created() },
	(t) => [pg.index().on(t.userId, t.createdAt)],
);

/** Addresses never to be written to again, kept as keyed hashes so a deleted contact stays suppressed. */
export const outreachSuppression = pg.pgTable(
	"outreach_suppression",
	{ userId: owner(), emailHash: pg.text("email_hash").notNull(), createdAt: created() },
	(t) => [pg.primaryKey({ columns: [t.userId, t.emailHash] })],
);

/** One private portfolio per account. It has no public address. */
export const portfolio = pg.pgTable("portfolio", {
	userId: owner().primaryKey(),
	title: pg.text("title").notNull(),
	headline: pg.text("headline").notNull().default(""),
	about: pg.text("about").notNull().default(""),
	template: pg.text("template").notNull().default("plain"),
	sections: pg.jsonb("sections").notNull().$type<unknown[]>().default([]),
	createdAt: created(),
	updatedAt: updated(),
});

/** Repository facts the person provided (typed, or read at their request). Never evidence of employment. */
export const evidenceRepository = pg.pgTable(
	"evidence_repository",
	{
		id: id(),
		userId: owner(),
		url: pg.text("url").notNull(),
		name: pg.text("name").notNull(),
		description: pg.text("description").notNull().default(""),
		languages: pg.jsonb("languages").notNull().$type<string[]>().default([]),
		topics: pg.jsonb("topics").notNull().$type<string[]>().default([]),
		readme: pg.text("readme").notNull().default(""),
		source: pg.text("source").notNull().default("typed"),
		readAt: at("read_at"),
		createdAt: created(),
		updatedAt: updated(),
	},
	(t) => [pg.uniqueIndex().on(t.userId, t.url)],
);

/** A learning resource the person chose for a gap a fit check named. lol does not suggest links itself. */
export const skillResource = pg.pgTable(
	"skill_resource",
	{
		id: id(),
		userId: owner(),
		skill: pg.text("skill").notNull(),
		url: pg.text("url").notNull(),
		note: pg.text("note").notNull().default(""),
		done: pg.boolean("done").notNull().default(false),
		createdAt: created(),
	},
	(t) => [pg.uniqueIndex().on(t.userId, t.skill, t.url)],
);

/** One application lined up to be filled in. lol never submits; this records what was approved and taken. */
export const applyQueueItem = pg.pgTable(
	"apply_queue_item",
	{
		id: id(),
		userId: owner(),
		applicationId: pg
			.text("application_id")
			.notNull()
			.references(() => application.id, { onDelete: "cascade" }),
		/** What the approved packet holds. Null until approved. */
		selection: pg.jsonb("selection").$type<PacketSelection>(),
		fingerprint: pg.text("fingerprint"),
		approvedAt: at("approved_at"),
		takenAt: at("taken_at"),
		removedAt: at("removed_at"),
		createdAt: created(),
	},
	(t) => [
		pg.index().on(t.userId, t.createdAt),
		pg
			.uniqueIndex("apply_queue_item_one_active")
			.on(t.userId, t.applicationId)
			.where(sql`removed_at is null`),
		pg.index().on(t.applicationId),
	],
);

/** The queue's log. The label is kept as text so a line still reads after its application is deleted. */
export const applyQueueEvent = pg.pgTable(
	"apply_queue_event",
	{
		id: id(),
		userId: owner(),
		applicationId: pg.text("application_id").references(() => application.id, { onDelete: "set null" }),
		action: pg.text("action").notNull(),
		label: pg.text("label").notNull().default(""),
		at: created(),
	},
	(t) => [pg.index().on(t.userId, t.at), pg.index().on(t.applicationId)],
);

export const applyQueueState = pg.pgTable("apply_queue_state", {
	userId: pg
		.text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	pausedAt: at("paused_at"),
});

/** What the account owner lets connected assistants do. No row means the careful defaults. */
export const assistantPolicy = pg.pgTable("assistant_policy", {
	userId: owner().primaryKey(),
	policy: pg.jsonb("policy").notNull().$type<AssistantPolicy>(),
	updatedAt: updated(),
});

/** One line per assistant call: which tool and how it ended. Never its arguments or results. */
export const assistantActivity = pg.pgTable(
	"assistant_activity",
	{
		id: id(),
		userId: owner(),
		name: pg.text("name").notNull(),
		category: pg.text("category").notNull().$type<AssistantActivity["category"]>(),
		outcome: pg.text("outcome").notNull().$type<AssistantActivity["outcome"]>(),
		method: pg.text("method").notNull().$type<AssistantActivity["method"]>(),
		createdAt: created(),
	},
	(t) => [pg.index().on(t.userId, t.createdAt)],
);
