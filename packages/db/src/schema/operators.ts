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
