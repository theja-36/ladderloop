import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const billing = vi.hoisted(() => {
	class WebhookRejected extends Error {
		constructor(readonly reason: string) {
			super(reason);
		}
	}
	return {
		WebhookRejected,
		provider: null as null | { id: string; verifyWebhook: (raw: string, headers: Headers) => unknown },
		apply: vi.fn(),
	};
});
vi.mock("@reactive-resume/api/features/billing", () => ({
	configuredBillingProvider: () => billing.provider,
	applyBillingEvent: billing.apply,
	WebhookRejected: billing.WebhookRejected,
}));

const { handleBillingWebhook } = await import("./billing-webhook");
const post = (body: string, headers: Record<string, string> = {}) =>
	new Request("https://lol.test/api/billing/webhook/fixture", { method: "POST", body, headers });

beforeEach(() => {
	billing.provider = null;
	billing.apply.mockReset();
});

describe("billing webhook route", () => {
	it("does not exist when no provider is configured, so an unconfigured server never looks like it takes payments", async () => {
		const response = await handleBillingWebhook(post("{}"), "fixture");
		expect(response.status).toBe(404);
		expect(billing.apply).not.toHaveBeenCalled();
	});

	it("does not answer for a provider that isn't the configured one", async () => {
		billing.provider = { id: "fixture", verifyWebhook: vi.fn() };
		expect((await handleBillingWebhook(post("{}"), "stripe")).status).toBe(404);
	});

	it("answers 400 with no detail for an unauthentic body and applies nothing", async () => {
		billing.provider = {
			id: "fixture",
			verifyWebhook: () => {
				throw new billing.WebhookRejected("bad-signature");
			},
		};
		const response = await handleBillingWebhook(post("{}"), "fixture");
		expect(response.status).toBe(400);
		expect(await response.text()).toBe("");
		expect(billing.apply).not.toHaveBeenCalled();
	});

	it("applies a verified event and returns its outcome, including a redelivery, with 200", async () => {
		billing.provider = { id: "fixture", verifyWebhook: () => ({ eventId: "e1" }) };
		billing.apply.mockResolvedValueOnce("applied").mockResolvedValueOnce("duplicate");
		expect(await (await handleBillingWebhook(post("{}"), "fixture")).json()).toEqual({ outcome: "applied" });
		const again = await handleBillingWebhook(post("{}"), "fixture");
		expect(again.status).toBe(200);
		expect(await again.json()).toEqual({ outcome: "duplicate" });
	});

	it("refuses an oversized body before reading or verifying it", async () => {
		const verify = vi.fn();
		billing.provider = { id: "fixture", verifyWebhook: verify };
		expect((await handleBillingWebhook(post("x".repeat(300_000)), "fixture")).status).toBe(413);
		expect(verify).not.toHaveBeenCalled();
	});

	it("answers 500 without leaking the failure when applying throws, so the provider retries", async () => {
		billing.provider = { id: "fixture", verifyWebhook: () => ({}) };
		billing.apply.mockRejectedValue(new Error("secret internal detail"));
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const response = await handleBillingWebhook(post("{}"), "fixture");
		expect(response.status).toBe(500);
		expect(await response.text()).toBe("");
		expect(JSON.stringify(log.mock.calls)).not.toContain("secret internal detail");
	});
});
