import * as pg from "drizzle-orm/pg-core";
import { user } from "./auth";

/**
 * A guide suggestion the person set aside. Holds a rule code and a hash of what it said, never the words: if what
 * the finding is about changes, it shows again.
 */
export const guideDismissal = pg.pgTable(
	"guide_dismissal",
	{
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** "account", or the application's id. */
		scope: pg.text("scope").notNull(),
		rule: pg.text("rule").notNull(),
		detailHash: pg.text("detail_hash").notNull(),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.primaryKey({ columns: [t.userId, t.scope, t.rule] })],
);
