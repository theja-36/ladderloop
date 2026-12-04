import * as pg from "drizzle-orm/pg-core";
import { user } from "./auth";

/**
 * A person's connected mailbox (D-086). Only Gmail, only at the person's choice, with the read and send scopes.
 * Tokens are stored encrypted (AES-GCM with ENCRYPTION_SECRET) and are never returned by any route. Disconnecting
 * deletes the row; Google is also asked to revoke the grant.
 */
export const mailConnection = pg.pgTable("mail_connection", {
	userId: pg
		.text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	provider: pg.text("provider").notNull().default("gmail"),
	/** The mailbox's own address: where applications are sent from. */
	address: pg.text("address").notNull(),
	accessToken: pg.text("access_token").notNull(),
	refreshToken: pg.text("refresh_token"),
	expiresAt: pg.timestamp("expires_at", { withTimezone: true }),
	scopes: pg.jsonb("scopes").notNull().$type<string[]>().default([]),
	connectedAt: pg.timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
	/** The last time replies were looked for. */
	lastSyncAt: pg.timestamp("last_sync_at", { withTimezone: true }),
	/** Set when Google refused the token: the person reconnects; nothing is sent or read until then. */
	brokenAt: pg.timestamp("broken_at", { withTimezone: true }),
});

/** One-time state for the Google consent screen: binds the callback to the person who started it. */
export const mailConnectState = pg.pgTable(
	"mail_connect_state",
	{
		state: pg.text("state").primaryKey(),
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		verifier: pg.text("verifier").notNull(),
		returnTo: pg.text("return_to").notNull(),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.index().on(t.userId)],
);
