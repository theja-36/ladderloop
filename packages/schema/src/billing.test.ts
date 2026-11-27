import type { BillingEvent, SubscriptionState } from "./billing";
import { describe, expect, it } from "vite-plus/test";
import { ENTITLED_STATUSES, entitlementsFor, nextSubscriptionState, PLANS } from "./billing";
import { signTimestampedHmac, verifyTimestampedHmac } from "./webhook-signature";

const at = (iso: string) => new Date(iso);
const event = (over: Partial<BillingEvent> = {}): BillingEvent => ({
	provider: "fixture",
	eventId: "evt_1",
	type: "subscription.updated",
	occurredAt: at("2026-11-18T10:00:00Z"),
	userId: "u1",
	customerId: "cus_1",
	subscriptionId: "sub_1",
	status: "active",
	planId: "extended",
	currentPeriodEnd: at("2026-12-18T10:00:00Z"),
	cancelAtPeriodEnd: false,
	...over,
});
const held = (over: Partial<SubscriptionState> = {}): SubscriptionState => ({
	planId: "extended",
	status: "active",
	providerSubscriptionId: "sub_1",
	currentPeriodEnd: at("2026-12-18T10:00:00Z"),
	cancelAtPeriodEnd: false,
	lastEventAt: at("2026-11-18T09:00:00Z"),
	...over,
});
const applied = (t: ReturnType<typeof nextSubscriptionState>) => {
	if (t.outcome !== "applied") throw new Error(`expected applied, got ${t.outcome}`);
	return t.state;
};

describe("plans and entitlements", () => {
	const defaults = { aiRequestsPerWeek: 100, aiRequestsPerWeekExtended: null };

	it("gives everyone the standard plan with the operator's number, and never more by accident", () => {
		expect(entitlementsFor(null, defaults)).toEqual({ planId: "standard", aiRequestsPerWeek: 100, source: "default" });
		// A paid plan with no operator number of its own falls back to the standard one.
		expect(entitlementsFor(held(), defaults)).toMatchObject({
			planId: "extended",
			aiRequestsPerWeek: 100,
			source: "subscription",
		});
		expect(entitlementsFor(held(), { ...defaults, aiRequestsPerWeekExtended: 500 })).toMatchObject({
			aiRequestsPerWeek: 500,
		});
	});

	it("follows the subscription status: in force while trialing, active or past due; otherwise the default plan", () => {
		for (const status of ENTITLED_STATUSES)
			expect(entitlementsFor(held({ status }), defaults, at("2026-11-20T00:00:00Z")).planId).toBe("extended");
		for (const status of ["incomplete", "unpaid", "canceled"] as const)
			expect(entitlementsFor(held({ status }), defaults).planId).toBe("standard");
	});

	it("ends a past-due plan once its paid period has passed", () => {
		const late = at("2026-12-19T00:00:00Z");
		expect(entitlementsFor(held({ status: "past_due" }), defaults, late).planId).toBe("standard");
		expect(entitlementsFor(held({ status: "active" }), defaults, late).planId).toBe("extended");
	});

	it("keeps 0 meaning no limit, as the operator's number", () => {
		expect(entitlementsFor(null, { aiRequestsPerWeek: 0, aiRequestsPerWeekExtended: null }).aiRequestsPerWeek).toBe(0);
	});

	it("lists plan labels without prices or terms", () => {
		expect(JSON.stringify(PLANS)).not.toMatch(/price|\$|€|£|trial|refund/i);
	});
});

describe("subscription state machine", () => {
	it("starts a subscription from nothing", () => {
		const state = applied(nextSubscriptionState(null, event({ type: "checkout.completed", status: "trialing" })));
		expect(state).toMatchObject({ status: "trialing", planId: "extended", providerSubscriptionId: "sub_1" });
	});

	it("moves active to past_due on a failed payment and back on a successful one", () => {
		const failed = applied(
			nextSubscriptionState(held(), event({ type: "payment.failed", occurredAt: at("2026-11-19T00:00:00Z") })),
		);
		expect(failed.status).toBe("past_due");
		const paid = applied(
			nextSubscriptionState(failed, event({ type: "payment.succeeded", occurredAt: at("2026-11-20T00:00:00Z") })),
		);
		expect(paid.status).toBe("active");
	});

	it("ignores payment events that don't fit the current state", () => {
		expect(nextSubscriptionState(held(), event({ type: "payment.succeeded" })).outcome).toBe("ignored-invalid");
		expect(nextSubscriptionState(held({ status: "past_due" }), event({ type: "payment.failed" })).outcome).toBe(
			"ignored-invalid",
		);
		expect(nextSubscriptionState(null, event({ type: "payment.failed" })).outcome).toBe("ignored-invalid");
	});

	it("ignores an event older than the last one applied (out-of-order delivery)", () => {
		expect(
			nextSubscriptionState(held(), event({ occurredAt: at("2026-11-18T08:00:00Z"), status: "canceled" })).outcome,
		).toBe("ignored-stale");
	});

	it("keeps a canceled subscription canceled, whatever arrives for it", () => {
		const canceled = applied(
			nextSubscriptionState(held(), event({ type: "subscription.canceled", occurredAt: at("2026-11-19T00:00:00Z") })),
		);
		expect(canceled).toMatchObject({ status: "canceled", cancelAtPeriodEnd: false });
		for (const type of ["subscription.updated", "payment.succeeded", "checkout.completed", "payment.failed"] as const)
			expect(nextSubscriptionState(canceled, event({ type, occurredAt: at("2026-11-21T00:00:00Z") })).outcome).toBe(
				"ignored-invalid",
			);
	});

	it("lets a new subscription replace a canceled one, but never a live one", () => {
		const canceled = held({ status: "canceled" });
		const fresh = applied(
			nextSubscriptionState(
				canceled,
				event({ type: "checkout.completed", subscriptionId: "sub_2", occurredAt: at("2026-11-22T00:00:00Z") }),
			),
		);
		expect(fresh).toMatchObject({ providerSubscriptionId: "sub_2", status: "active" });
		expect(nextSubscriptionState(held(), event({ subscriptionId: "sub_2" })).outcome).toBe(
			"ignored-other-subscription",
		);
	});

	it("records a scheduled cancellation without ending the plan", () => {
		const state = applied(
			nextSubscriptionState(held(), event({ cancelAtPeriodEnd: true, occurredAt: at("2026-11-19T00:00:00Z") })),
		);
		expect(state).toMatchObject({ status: "active", cancelAtPeriodEnd: true });
		expect(
			entitlementsFor(state, { aiRequestsPerWeek: 1, aiRequestsPerWeekExtended: 9 }, at("2026-11-20T00:00:00Z")).planId,
		).toBe("extended");
	});

	it("refuses an update that names no status", () => {
		expect(nextSubscriptionState(held(), event({ status: null })).outcome).toBe("ignored-invalid");
	});
});

describe("timestamped HMAC webhook signatures", () => {
	const body = JSON.stringify({ id: "evt_1" });
	const secret = "synthetic-webhook-secret";
	const now = Date.UTC(2026, 10, 18, 10, 0, 0);

	it("accepts a correctly signed fresh body", () => {
		expect(verifyTimestampedHmac({ rawBody: body, header: signTimestampedHmac(body, secret, now), secret, now })).toBe(
			true,
		);
	});

	it("rejects a changed body, a wrong secret, a missing or malformed header, and a replay outside the window", () => {
		const header = signTimestampedHmac(body, secret, now);
		expect(verifyTimestampedHmac({ rawBody: `${body} `, header, secret, now })).toBe(false);
		expect(verifyTimestampedHmac({ rawBody: body, header, secret: "other", now })).toBe(false);
		expect(verifyTimestampedHmac({ rawBody: body, header: null, secret, now })).toBe(false);
		expect(verifyTimestampedHmac({ rawBody: body, header: "t=abc,v1=zz", secret, now })).toBe(false);
		expect(verifyTimestampedHmac({ rawBody: body, header, secret, now: now + 10 * 60_000 })).toBe(false);
		expect(verifyTimestampedHmac({ rawBody: body, header, secret: "", now })).toBe(false);
	});
});
