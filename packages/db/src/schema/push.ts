import * as pg from "drizzle-orm/pg-core";
import { generateId } from "@reactive-resume/utils/string";
import { user } from "./auth";

/**
 * A device a person allowed to receive push notifications: a phone (an Expo push token) or a browser (a Web Push
 * subscription). Created only from that device, at the person's request; removed when they turn it off, sign out
 * there, or the push service says the device is gone. Messages carry a kind and a link, never personal details.
 */
export const pushSubscription = pg.pgTable(
	"push_subscription",
	{
		id: pg
			.text("id")
			.primaryKey()
			.$defaultFn(() => generateId()),
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		/** `expo` (phone) or `web` (browser). */
		kind: pg.text("kind").notNull(),
		/** The Expo push token, or the Web Push endpoint URL. */
		target: pg.text("target").notNull(),
		/** Web Push only: the browser's public key and auth secret (base64url). */
		p256dh: pg.text("p256dh"),
		auth: pg.text("auth"),
		/** A label the person can recognise in Settings ("iPhone", "Chrome on Mac"). */
		label: pg.text("label").notNull().default(""),
		failures: pg.integer("failures").notNull().default(0),
		lastSentAt: pg.timestamp("last_sent_at", { withTimezone: true }),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.uniqueIndex().on(t.userId, t.target), pg.index().on(t.target)],
);
