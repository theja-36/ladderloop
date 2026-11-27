import type { DbOrTx } from "@reactive-resume/db/client";
import type { BillingEvent, Entitlements, OperatorDefaults, SubscriptionState } from "@reactive-resume/schema/billing";
import { eq } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as schema from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { entitlementsFor, nextSubscriptionState } from "@reactive-resume/schema/billing";

export const operatorDefaults = (): OperatorDefaults => ({
	aiRequestsPerWeek: env.AI_REQUESTS_PER_WEEK,
	aiRequestsPerWeekExtended: env.AI_REQUESTS_PER_WEEK_EXTENDED ?? null,
});

const toState = (row: typeof schema.subscription.$inferSelect): SubscriptionState => ({
	planId: row.planId,
	status: row.status,
	providerSubscriptionId: row.providerSubscriptionId,
	currentPeriodEnd: row.currentPeriodEnd,
	cancelAtPeriodEnd: row.cancelAtPeriodEnd,
	lastEventAt: row.lastEventAt,
});

/** An account's entitlements, decided on the server from its own subscription row. */
export async function entitlementsForUser(reader: DbOrTx, userId: string, now = new Date()): Promise<Entitlements> {
	const [row] = await reader.select().from(schema.subscription).where(eq(schema.subscription.userId, userId));
	return entitlementsFor(row ? toState(row) : null, operatorDefaults(), now);
}

export type ApplyOutcome =
	| "applied"
	| "duplicate"
	| "ignored-stale"
	| "ignored-invalid"
	| "ignored-other-subscription"
	| "ignored-unknown-user";

/**
 * Apply one verified provider event. Idempotent: the (provider, event id) pair is recorded first, and a redelivery
 * finds it and changes nothing. Serialized per account, so two events for one account never interleave. An event that
 * names no account, or one that doesn't exist, is recorded and applied to no one.
 */
export function applyBillingEvent(event: BillingEvent): Promise<ApplyOutcome> {
	return db.transaction(async (tx) => {
		// Serialize events per account (the same lock the usage and document paths take).
		const [owner] = event.userId
			? await tx
					.select({ id: schema.user.id })
					.from(schema.user)
					.where(eq(schema.user.id, event.userId))
					.for("no key update")
			: [];
		const [recorded] = await tx
			.insert(schema.billingEvent)
			.values({
				provider: event.provider,
				eventId: event.eventId,
				type: event.type,
				userId: event.userId,
				occurredAt: event.occurredAt,
				outcome: "pending",
			})
			.onConflictDoNothing()
			.returning({ id: schema.billingEvent.id });
		if (!recorded) return "duplicate";

		const finish = async (outcome: ApplyOutcome) => {
			await tx.update(schema.billingEvent).set({ outcome }).where(eq(schema.billingEvent.id, recorded.id));
			return outcome;
		};

		if (!event.userId || !owner) return finish("ignored-unknown-user");

		const [row] = await tx.select().from(schema.subscription).where(eq(schema.subscription.userId, event.userId));
		const transition = nextSubscriptionState(row ? toState(row) : null, event);
		if (transition.outcome !== "applied") return finish(transition.outcome);

		const { state } = transition;
		const values = {
			planId: state.planId,
			status: state.status,
			provider: event.provider,
			providerCustomerId: event.customerId ?? row?.providerCustomerId ?? null,
			providerSubscriptionId: state.providerSubscriptionId,
			currentPeriodEnd: state.currentPeriodEnd,
			cancelAtPeriodEnd: state.cancelAtPeriodEnd,
			lastEventAt: state.lastEventAt,
		};
		await tx
			.insert(schema.subscription)
			.values({ userId: event.userId, ...values })
			.onConflictDoUpdate({ target: schema.subscription.userId, set: values });
		return finish("applied");
	});
}

export async function getSubscription(userId: string) {
	const [row] = await db.select().from(schema.subscription).where(eq(schema.subscription.userId, userId));
	return row ?? null;
}
