import z from "zod";

/**
 * Plans, entitlements and the subscription state machine (D-027). Provider-independent: no payment provider is
 * selected, and nothing here states a price, a trial length or a refund term. Those belong to the owner and to the
 * provider adapter that is eventually chosen.
 *
 * Entitlements are decided on the server from the subscription row; a client can only read them.
 */

export const PLAN_IDS = ["standard", "extended"] as const;
export const planIdSchema = z.enum(PLAN_IDS);
export type PlanId = z.infer<typeof planIdSchema>;

/** What a plan allows. `null` means the operator's own default applies (see `entitlementsFor`). */
export type PlanLimits = { aiRequestsPerWeek: number | null };

export type Plan = { id: PlanId; label: string; limits: PlanLimits };

/**
 * Every account is on `standard` unless a live subscription grants another plan. The numbers are not product
 * promises: the operator sets them (`AI_REQUESTS_PER_WEEK`, `AI_REQUESTS_PER_WEEK_EXTENDED`), and an unset extended
 * limit falls back to the standard one, so adding a plan never grants more by accident.
 */
export const PLANS: Readonly<Record<PlanId, Plan>> = {
	standard: { id: "standard", label: "Standard", limits: { aiRequestsPerWeek: null } },
	extended: { id: "extended", label: "Extended", limits: { aiRequestsPerWeek: null } },
};

export const SUBSCRIPTION_STATUSES = ["incomplete", "trialing", "active", "past_due", "unpaid", "canceled"] as const;
export const subscriptionStatusSchema = z.enum(SUBSCRIPTION_STATUSES);
export type SubscriptionStatus = z.infer<typeof subscriptionStatusSchema>;

/** The states in which a subscription's plan is in force. `past_due` keeps it while the provider retries payment. */
export const ENTITLED_STATUSES: readonly SubscriptionStatus[] = ["trialing", "active", "past_due"];

export type SubscriptionState = {
	planId: PlanId;
	status: SubscriptionStatus;
	providerSubscriptionId: string | null;
	currentPeriodEnd: Date | null;
	cancelAtPeriodEnd: boolean;
	/** When the newest event applied to this state occurred (at the provider), to ignore older ones. */
	lastEventAt: Date | null;
};

export type OperatorDefaults = { aiRequestsPerWeek: number; aiRequestsPerWeekExtended: number | null };

export type Entitlements = { planId: PlanId; aiRequestsPerWeek: number; source: "default" | "subscription" };

/**
 * The entitlements an account has, from its subscription (or none). A subscription that is not in force (canceled,
 * unpaid, incomplete) gives the default plan; so does a past-due period end that has already passed.
 */
export function entitlementsFor(
	subscription: Pick<SubscriptionState, "planId" | "status" | "currentPeriodEnd"> | null,
	defaults: OperatorDefaults,
	now = new Date(),
): Entitlements {
	const inForce =
		subscription !== null &&
		ENTITLED_STATUSES.includes(subscription.status) &&
		(subscription.currentPeriodEnd === null ||
			subscription.currentPeriodEnd.getTime() > now.getTime() ||
			subscription.status !== "past_due");
	const planId: PlanId = inForce && subscription ? subscription.planId : "standard";
	const limit = PLANS[planId].limits.aiRequestsPerWeek;
	const aiRequestsPerWeek =
		limit !== null
			? limit
			: planId === "extended" && defaults.aiRequestsPerWeekExtended !== null
				? defaults.aiRequestsPerWeekExtended
				: defaults.aiRequestsPerWeek;
	return { planId, aiRequestsPerWeek, source: inForce ? "subscription" : "default" };
}

// ---- Provider-neutral billing events ------------------------------------------------------------------------------

export const BILLING_EVENT_TYPES = [
	"checkout.completed",
	"subscription.updated",
	"subscription.canceled",
	"payment.failed",
	"payment.succeeded",
] as const;

/** What an adapter hands the core after it has verified a provider's webhook. The core never sees provider formats. */
export const billingEventSchema = z.object({
	provider: z.string().min(1).max(40),
	/** The provider's own unique event ID: the idempotency key. */
	eventId: z.string().min(1).max(200),
	type: z.enum(BILLING_EVENT_TYPES),
	occurredAt: z.date(),
	/** The lol account the provider recorded at checkout. An event without one is kept but applied to no one. */
	userId: z.string().min(1).nullable(),
	customerId: z.string().max(200).nullable(),
	subscriptionId: z.string().max(200).nullable(),
	status: subscriptionStatusSchema.nullable(),
	planId: planIdSchema.nullable(),
	currentPeriodEnd: z.date().nullable(),
	cancelAtPeriodEnd: z.boolean().nullable(),
});
export type BillingEvent = z.infer<typeof billingEventSchema>;

export type Transition =
	| { outcome: "applied"; state: SubscriptionState }
	| { outcome: "ignored-stale" | "ignored-invalid" | "ignored-other-subscription" };

const EMPTY: SubscriptionState = {
	planId: "standard",
	status: "canceled",
	providerSubscriptionId: null,
	currentPeriodEnd: null,
	cancelAtPeriodEnd: false,
	lastEventAt: null,
};

/**
 * The next subscription state after an event, or why the event changes nothing.
 *
 * - An event older than the last one applied is stale and ignored (providers deliver out of order and retry).
 * - An event about a different subscription than the one held is ignored unless the held one has ended: a new
 *   subscription may replace a canceled one, never a live one.
 * - `canceled` is terminal for its subscription: only a different subscription ID can follow it.
 * - Payment events move only between `active` and `past_due`, and never revive a canceled subscription.
 */
export function nextSubscriptionState(current: SubscriptionState | null, event: BillingEvent): Transition {
	const held = current ?? EMPTY;
	const hasHeld = current !== null && current.status !== "canceled";
	if (held.lastEventAt && event.occurredAt.getTime() < held.lastEventAt.getTime()) return { outcome: "ignored-stale" };
	if (
		event.subscriptionId &&
		held.providerSubscriptionId &&
		event.subscriptionId !== held.providerSubscriptionId &&
		hasHeld
	)
		return { outcome: "ignored-other-subscription" };

	const sameSubscription = !event.subscriptionId || event.subscriptionId === held.providerSubscriptionId;
	const base = sameSubscription || !held.providerSubscriptionId ? held : EMPTY;
	if (base.status === "canceled" && base.providerSubscriptionId && sameSubscription) {
		// A canceled subscription stays canceled whatever arrives for it.
		return { outcome: "ignored-invalid" };
	}
	const common = {
		providerSubscriptionId: event.subscriptionId ?? base.providerSubscriptionId,
		lastEventAt: event.occurredAt,
	};

	switch (event.type) {
		case "checkout.completed":
		case "subscription.updated": {
			if (!event.status) return { outcome: "ignored-invalid" };
			return {
				outcome: "applied",
				state: {
					...base,
					...common,
					status: event.status,
					planId: event.planId ?? base.planId,
					currentPeriodEnd: event.currentPeriodEnd ?? base.currentPeriodEnd,
					cancelAtPeriodEnd: event.cancelAtPeriodEnd ?? base.cancelAtPeriodEnd,
				},
			};
		}
		case "subscription.canceled":
			return { outcome: "applied", state: { ...base, ...common, status: "canceled", cancelAtPeriodEnd: false } };
		case "payment.failed":
			if (base.status !== "active" && base.status !== "trialing") return { outcome: "ignored-invalid" };
			return { outcome: "applied", state: { ...base, ...common, status: "past_due" } };
		case "payment.succeeded":
			if (base.status !== "past_due" && base.status !== "incomplete") return { outcome: "ignored-invalid" };
			return { outcome: "applied", state: { ...base, ...common, status: "active" } };
	}
}
