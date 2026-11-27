import type { BillingEvent } from "@reactive-resume/schema/billing";
import { env } from "@reactive-resume/env/server";
import { billingEventSchema } from "@reactive-resume/schema/billing";
import { verifyTimestampedHmac } from "@reactive-resume/schema/webhook-signature";

/**
 * The boundary between lol's billing core and a payment provider (D-027). An adapter does two things the core must not:
 * verify that a webhook really came from the provider, and translate its format into a `BillingEvent`. The core
 * applies events; it never sees a provider's payloads, keys or SDK.
 *
 * No real adapter exists. When the owner chooses a provider, its adapter implements this interface, is added to
 * `adapters`, and is verified against that provider's own documentation and test mode: until then nothing here is
 * evidence that live billing works.
 */
export interface BillingProviderAdapter {
	readonly id: string;
	/** Verify the raw request and return the normalized event. Throws `WebhookRejected` for anything not authentic. */
	verifyWebhook(rawBody: string, headers: Headers): BillingEvent;
	/** Absent until the adapter can create a checkout session. A missing method means checkout is not available. */
	createCheckout?(input: { userId: string; planId: string; returnUrl: string }): Promise<{ url: string }>;
}

export class WebhookRejected extends Error {
	constructor(readonly reason: "bad-signature" | "malformed") {
		super(reason);
	}
}

/**
 * A local test double that proves the core's behavior with a timestamped-HMAC scheme and a simple JSON shape. It is
 * not a provider: it exists so scenarios can be exercised without one, and it is refused in production by the
 * environment check.
 */
export const fixtureAdapter: BillingProviderAdapter = {
	id: "fixture",
	verifyWebhook(rawBody, headers) {
		const secret = env.BILLING_WEBHOOK_SECRET ?? "";
		if (!verifyTimestampedHmac({ rawBody, header: headers.get("x-lol-signature"), secret }))
			throw new WebhookRejected("bad-signature");
		let json: unknown;
		try {
			json = JSON.parse(rawBody);
		} catch {
			throw new WebhookRejected("malformed");
		}
		const parsed = billingEventSchema.safeParse(
			json && typeof json === "object"
				? {
						...json,
						provider: "fixture",
						occurredAt: new Date(String((json as { occurredAt?: unknown }).occurredAt)),
						currentPeriodEnd: dateOrNull((json as { currentPeriodEnd?: unknown }).currentPeriodEnd),
					}
				: null,
		);
		if (!parsed.success) throw new WebhookRejected("malformed");
		return parsed.data;
	},
};

const dateOrNull = (value: unknown) => (value === null || value === undefined ? null : new Date(String(value)));

const adapters: Record<string, BillingProviderAdapter> = { fixture: fixtureAdapter };

/** The configured adapter, or null when no provider is configured (the default). */
export function configuredBillingProvider(): BillingProviderAdapter | null {
	return env.BILLING_PROVIDER === "none" ? null : (adapters[env.BILLING_PROVIDER] ?? null);
}
