import { ORPCError } from "@orpc/client";
import z from "zod";
import { db } from "@reactive-resume/db/client";
import { planIdSchema, PLANS, subscriptionStatusSchema } from "@reactive-resume/schema/billing";
import { protectedProcedure } from "../../context";
import { readWeeklyAiUsage } from "../ai/usage";
import { configuredBillingProvider } from "./providers";
import { entitlementsForUser, getSubscription } from "./service";

const statusOutput = z.object({
	configured: z
		.boolean()
		.describe("Whether a payment provider is configured on this server. False means nothing can be bought."),
	checkoutAvailable: z
		.boolean()
		.describe("Whether this server can start a checkout. Never true without a working adapter."),
	plan: z.object({ id: planIdSchema, label: z.string() }),
	entitlements: z.object({
		aiRequestsPerWeek: z
			.number()
			.int()
			.nonnegative()
			.describe("Model requests per UTC calendar week; 0 means no limit."),
		source: z.enum(["default", "subscription"]),
	}),
	subscription: z
		.object({
			status: subscriptionStatusSchema,
			planId: planIdSchema,
			currentPeriodEnd: z.date().nullable(),
			cancelAtPeriodEnd: z.boolean(),
		})
		.nullable(),
	aiRequestsThisWeek: z
		.number()
		.int()
		.nonnegative()
		.describe("In the account's own calendar week, as the usage meter shows it."),
});

export const billingRouter = {
	status: protectedProcedure
		.route({
			method: "GET",
			path: "/billing/status",
			tags: ["Billing"],
			operationId: "getBillingStatus",
			summary: "Get the account's plan and billing status",
			description:
				"Returns the authenticated account's plan, its server-enforced entitlements, its subscription state if any, and whether billing is configured on this server. Read-only: plans change only through verified provider events.",
			successDescription: "The account's plan and billing status.",
		})
		.input(z.object({}).optional())
		.output(statusOutput)
		.handler(async ({ context }) => {
			const userId = context.user.id;
			const [entitlements, subscription, usage] = await Promise.all([
				entitlementsForUser(db, userId),
				getSubscription(userId),
				readWeeklyAiUsage(userId, undefined, true),
			]);
			const provider = configuredBillingProvider();
			return {
				configured: provider !== null,
				checkoutAvailable: Boolean(provider?.createCheckout),
				plan: { id: entitlements.planId, label: PLANS[entitlements.planId].label },
				entitlements: { aiRequestsPerWeek: entitlements.aiRequestsPerWeek, source: entitlements.source },
				subscription: subscription
					? {
							status: subscription.status,
							planId: subscription.planId,
							currentPeriodEnd: subscription.currentPeriodEnd,
							cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
						}
					: null,
				// Shown against the allowance, so it leaves out what the allowance never counts for local search reading.
				aiRequestsThisWeek: usage.groups.reduce(
					(sum, group) => (group.action === "query-understanding" ? sum : sum + group.requests),
					0,
				),
			};
		}),

	startCheckout: protectedProcedure
		.route({
			method: "POST",
			path: "/billing/checkout",
			tags: ["Billing"],
			operationId: "startBillingCheckout",
			summary: "Start a checkout for a plan",
			description:
				"Creates a payment-provider checkout session. Refuses with BILLING_NOT_CONFIGURED when this server has no provider adapter that can create one, which is the case until the owner selects and verifies a provider.",
		})
		.input(z.object({ planId: planIdSchema.exclude(["standard"]) }))
		.output(z.object({ url: z.string() }))
		.errors({ BILLING_NOT_CONFIGURED: { status: 409, message: "Billing isn't set up on this server." } })
		.handler(async ({ input, context, errors }) => {
			const provider = configuredBillingProvider();
			if (!provider?.createCheckout) throw errors.BILLING_NOT_CONFIGURED();
			const returnUrl = `${new URL(context.reqHeaders.get("origin") ?? "http://localhost").origin}/dashboard/settings/plan`;
			try {
				return await provider.createCheckout({ userId: context.user.id, planId: input.planId, returnUrl });
			} catch {
				throw new ORPCError("BAD_GATEWAY", { message: "Couldn't start the checkout. Try again later." });
			}
		}),
};
