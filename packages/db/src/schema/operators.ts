import * as pg from "drizzle-orm/pg-core";
import { generateId } from "@reactive-resume/utils/string";
import { user } from "./auth";

/**
 * Every change to who is an operator (an account with the admin role), made in Settings, Operators (D-089): who was
 * given or lost the role, by whom, when and why. Names are kept as they were, so the record survives a deleted account.
 */
export const operatorRoleChange = pg.pgTable(
	"operator_role_change",
	{
		id: pg
			.text("id")
			.primaryKey()
			.$defaultFn(() => generateId()),
		action: pg.text("action").notNull(),
		targetId: pg.text("target_id").references(() => user.id, { onDelete: "set null" }),
		targetName: pg.text("target_name").notNull(),
		changedBy: pg.text("changed_by").references(() => user.id, { onDelete: "set null" }),
		changedByName: pg.text("changed_by_name").notNull(),
		reason: pg.text("reason").notNull(),
		changedAt: pg.timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.index().on(t.changedAt), pg.index().on(t.targetId), pg.index().on(t.changedBy)],
);

/**
 * Every ban and lift made in Settings, Banned accounts (D-090): which account, by whom, when, why and until when.
 * The reason stays here for operators and is never shown to the banned person. Names are kept as they were, so the
 * record survives a deleted account.
 */
export const accountBanChange = pg.pgTable(
	"account_ban_change",
	{
		id: pg
			.text("id")
			.primaryKey()
			.$defaultFn(() => generateId()),
		action: pg.text("action").notNull(),
		targetId: pg.text("target_id").references(() => user.id, { onDelete: "set null" }),
		targetName: pg.text("target_name").notNull(),
		changedBy: pg.text("changed_by").references(() => user.id, { onDelete: "set null" }),
		changedByName: pg.text("changed_by_name").notNull(),
		reason: pg.text("reason").notNull(),
		/** For a ban: when it ends by itself; null means until an operator lifts it. */
		expiresAt: pg.timestamp("expires_at", { withTimezone: true }),
		changedAt: pg.timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.index().on(t.changedAt), pg.index().on(t.targetId), pg.index().on(t.changedBy)],
);

/**
 * Operator actions that have no record of their own (D-091): board added, changed, paused, resumed, stopped, removed
 * or read now, and
 * a sponsor register removed. Written after the action succeeds, with the operator's name as it was and a short
 * subject (the board or register), never user data. Settings, Audit log reads this with the other operator records.
 */
export const operatorAction = pg.pgTable(
	"operator_action",
	{
		id: pg
			.text("id")
			.primaryKey()
			.$defaultFn(() => generateId()),
		/** board.add, board.update, board.retire, board.remove, board.read, board.pause, board.resume, register.remove */
		kind: pg.text("kind").notNull(),
		subject: pg.text("subject").notNull(),
		/** A short summary of what changed (counts, a new interval); never vendor or user text. */
		detail: pg.text("detail"),
		actorId: pg.text("actor_id").references(() => user.id, { onDelete: "set null" }),
		actorName: pg.text("actor_name").notNull(),
		at: pg.timestamp("at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.index().on(t.at), pg.index().on(t.actorId)],
);
