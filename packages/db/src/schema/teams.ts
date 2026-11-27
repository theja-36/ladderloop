// Teams and human review (product-v4). Deleting the owner's account deletes the team and everything in it; deleting a
// member's account removes what they put in it.
import type { ReviewLine, ReviewState, TeamRole } from "@reactive-resume/schema/teams";
import * as pg from "drizzle-orm/pg-core";
import { generateId } from "@reactive-resume/utils/string";
import { application } from "./applications";
import { user } from "./auth";

const id = () =>
	pg
		.text("id")
		.primaryKey()
		.$defaultFn(() => generateId());
const person = (name: string) =>
	pg
		.text(name)
		.notNull()
		.references(() => user.id, { onDelete: "cascade" });
const at = (name: string) => pg.timestamp(name, { withTimezone: true });
const created = () => at("created_at").notNull().defaultNow();

export const team = pg.pgTable(
	"team",
	{
		id: id(),
		ownerId: person("owner_id"),
		name: pg.text("name").notNull(),
		sharingEnabled: pg.boolean("sharing_enabled").notNull().default(true),
		/** A second manager reads a review before the person who asked for it does. */
		requireApproval: pg.boolean("require_approval").notNull().default(false),
		createdAt: created(),
	},
	(t) => [pg.index().on(t.ownerId)],
);

const inTeam = () =>
	pg
		.text("team_id")
		.notNull()
		.references(() => team.id, { onDelete: "cascade" });

export const teamMember = pg.pgTable(
	"team_member",
	{
		teamId: inTeam(),
		userId: person("user_id"),
		role: pg.text("role").notNull().$type<TeamRole>(),
		createdAt: created(),
	},
	(t) => [pg.primaryKey({ columns: [t.teamId, t.userId] }), pg.index().on(t.userId)],
);

/** lol sends no mail: the inviter passes the link on. Only a hash of its token is kept. */
export const teamInvite = pg.pgTable(
	"team_invite",
	{
		id: id(),
		teamId: inTeam(),
		email: pg.text("email").notNull(),
		role: pg.text("role").notNull().$type<TeamRole>(),
		tokenHash: pg.text("token_hash").notNull().unique(),
		createdAt: created(),
		expiresAt: at("expires_at").notNull(),
		acceptedAt: at("accepted_at"),
		revokedAt: at("revoked_at"),
	},
	(t) => [pg.index().on(t.teamId, t.createdAt)],
);

export const teamResource = pg.pgTable(
	"team_resource",
	{
		id: id(),
		teamId: inTeam(),
		userId: person("user_id"),
		title: pg.text("title").notNull(),
		url: pg.text("url").notNull().default(""),
		note: pg.text("note").notNull().default(""),
		createdAt: created(),
	},
	(t) => [pg.index().on(t.teamId), pg.index().on(t.userId)],
);

/** One application its owner put on a team's board. The board reads employer, role and stage, nothing else. */
export const teamSharedApplication = pg.pgTable(
	"team_shared_application",
	{
		teamId: inTeam(),
		userId: person("user_id"),
		applicationId: pg
			.text("application_id")
			.notNull()
			.references(() => application.id, { onDelete: "cascade" }),
		createdAt: created(),
	},
	(t) => [
		pg.primaryKey({ columns: [t.teamId, t.applicationId] }),
		pg.index().on(t.userId),
		pg.index().on(t.applicationId),
	],
);

export const teamReview = pg.pgTable(
	"team_review",
	{
		id: id(),
		teamId: inTeam(),
		requesterId: person("requester_id"),
		reviewerId: pg.text("reviewer_id").references(() => user.id, { onDelete: "set null" }),
		kind: pg.text("kind").notNull().$type<"resume" | "letter">(),
		title: pg.text("title").notNull(),
		/** A copy of the text as it was when asked. Contact fields are never copied. Emptied on withdrawal. */
		lines: pg.jsonb("lines").notNull().$type<ReviewLine[]>(),
		question: pg.text("question").notNull().default(""),
		state: pg.text("state").notNull().$type<ReviewState>(),
		dueOn: pg.date("due_on", { mode: "string" }).notNull(),
		createdAt: created(),
		deliveredAt: at("delivered_at"),
		closedAt: at("closed_at"),
	},
	(t) => [pg.index().on(t.teamId, t.createdAt), pg.index().on(t.requesterId), pg.index().on(t.reviewerId)],
);

export const teamReviewComment = pg.pgTable(
	"team_review_comment",
	{
		id: id(),
		reviewId: pg
			.text("review_id")
			.notNull()
			.references(() => teamReview.id, { onDelete: "cascade" }),
		userId: person("user_id"),
		lineKey: pg.text("line_key"),
		body: pg.text("body").notNull(),
		createdAt: created(),
	},
	(t) => [pg.index().on(t.reviewId, t.createdAt), pg.index().on(t.userId)],
);

/** What happened in a team, in names and actions only. Never document text or comments. */
export const teamEvent = pg.pgTable(
	"team_event",
	{
		id: id(),
		teamId: inTeam(),
		userId: pg.text("user_id").references(() => user.id, { onDelete: "set null" }),
		action: pg.text("action").notNull(),
		detail: pg.text("detail").notNull().default(""),
		createdAt: created(),
	},
	(t) => [pg.index().on(t.teamId, t.createdAt), pg.index().on(t.userId)],
);
