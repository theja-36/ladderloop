import type { PlanId, SubscriptionStatus } from "@reactive-resume/schema/billing";
import * as pg from "drizzle-orm/pg-core";
import { generateId } from "@reactive-resume/utils/string";
import { user } from "./auth";

/**
 * One row per account that has (or had) a subscription with a payment provider. Written only by the server when a
 * verified provider event is applied (`features/billing`); never by a client. Deleting the account removes it.
 */
export const subscription = pg.pgTable("subscription", {
	userId: pg
		.text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	planId: pg.text("plan_id").$type<PlanId>().notNull(),
	status: pg.text("status").$type<SubscriptionStatus>().notNull(),
	provider: pg.text("provider").notNull(),
	providerCustomerId: pg.text("provider_customer_id"),
	providerSubscriptionId: pg.text("provider_subscription_id"),
	currentPeriodEnd: pg.timestamp("current_period_end", { withTimezone: true }),
	cancelAtPeriodEnd: pg.boolean("cancel_at_period_end").notNull().default(false),
	// When the newest applied event happened at the provider: older events are ignored.
	lastEventAt: pg.timestamp("last_event_at", { withTimezone: true }),
	updatedAt: pg
		.timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date()),
});

/**
 * Every verified provider event, once. The unique (provider, event id) is the idempotency key: a redelivery inserts
 * nothing and changes nothing. No payload is stored (it can hold personal and payment data); only what was decided.
 */
export const billingEvent = pg.pgTable(
	"billing_event",
	{
		id: pg
			.text("id")
			.primaryKey()
			.$defaultFn(() => generateId()),
		provider: pg.text("provider").notNull(),
		eventId: pg.text("event_id").notNull(),
		type: pg.text("type").notNull(),
		// No foreign key: an event may name an account that has since been deleted, and the record of it should remain.
		userId: pg.text("user_id"),
		occurredAt: pg.timestamp("occurred_at", { withTimezone: true }).notNull(),
		receivedAt: pg.timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
		outcome: pg.text("outcome").notNull(),
	},
	(t) => [pg.uniqueIndex().on(t.provider, t.eventId), pg.index().on(t.userId)],
);
