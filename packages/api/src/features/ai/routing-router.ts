import type { AiTaskClass } from "@reactive-resume/ai/task-policy";
import { z } from "zod";
import { AI_TASK_POLICY, planAiTask } from "@reactive-resume/ai/task-policy";
import { env } from "@reactive-resume/env/server";
import { aiActionSchema } from "@reactive-resume/schema/ai-usage";
import { protectedProcedure } from "../../context";
import { aiProvidersService } from "../ai-providers/service";
import {
	aiCostReport,
	effectiveCapMicros,
	isLocalAiUrl,
	localAiHealth,
	monthlySpendMicros,
	operatorCapMicros,
	readAiPreference,
	saveAiPreference,
} from "./routing";
import { resolveAiBaseUrl } from "./url-policy";

const taskSchema = z.enum(Object.keys(AI_TASK_POLICY) as [AiTaskClass, ...AiTaskClass[]]);

const routingSchema = z.object({
	privacyMode: z.enum(["standard", "local-only"]),
	local: z.object({
		state: z.enum(["ready", "not-configured", "unreachable", "model-missing"]),
		model: z.string().nullable(),
		latencyMs: z.number().int().nullable(),
		checkedAt: z.date().nullable(),
	}),
	/** Where the person's own AI actions would go. */
	connection: z.enum(["none", "local", "remote"]),
	spend: z.object({
		monthMicros: z.number().int(),
		/** Requests this month with no price, which the total therefore leaves out. */
		unpricedRequests: z.number().int(),
		ownCapMicros: z.number().int().nullable(),
		operatorCapMicros: z.number().int().nullable(),
		effectiveCapMicros: z.number().int().nullable(),
	}),
	tasks: z.array(
		z.object({
			task: taskSchema,
			tier: z.enum(["local", "paid"]),
			available: z.boolean(),
			route: z.enum(["local", "connection", "rules", "none"]),
			reason: z
				.enum([
					"local-not-configured",
					"local-unreachable",
					"local-model-missing",
					"no-connection",
					"privacy-local-only",
				])
				.nullable(),
		}),
	),
});

/** The connection a person-initiated action would use, and whether it is the operator's local endpoint. */
async function connectionKind(userId: string): Promise<"none" | "local" | "remote"> {
	let providers: Awaited<ReturnType<typeof aiProvidersService.list>>;
	try {
		providers = await aiProvidersService.list({ userId });
	} catch {
		return "none";
	}
	const provider = providers.find((entry) => entry.enabled && entry.testStatus === "success");
	if (!provider) return "none";
	try {
		const baseURL = (env.AI_PROVIDER ? env.AI_BASE_URL : provider.baseURL) ?? null;
		return isLocalAiUrl(resolveAiBaseUrl({ provider: provider.provider, baseURL })) ? "local" : "remote";
	} catch {
		return "remote";
	}
}

async function readRouting(userId: string, recheck = false) {
	const [preference, health, connection, spend] = await Promise.all([
		readAiPreference(userId),
		localAiHealth(Date.now(), recheck),
		connectionKind(userId),
		monthlySpendMicros(userId),
	]);
	return {
		privacyMode: preference.privacyMode,
		local: { ...health, model: env.AI_LOCAL_BASE_URL ? (env.AI_LOCAL_MODEL ?? null) : null },
		connection,
		spend: {
			monthMicros: spend.spentMicros,
			unpricedRequests: spend.unpricedRequests,
			ownCapMicros: preference.monthlyCapMicros,
			operatorCapMicros: operatorCapMicros(),
			effectiveCapMicros: effectiveCapMicros(preference.monthlyCapMicros),
		},
		tasks: (Object.keys(AI_TASK_POLICY) as AiTaskClass[]).map((task) => {
			const plan = planAiTask(task, { privacyMode: preference.privacyMode, local: health.state, connection });
			return {
				task,
				tier: AI_TASK_POLICY[task].tier,
				available: plan.available,
				route: plan.route,
				reason: plan.available ? null : plan.reason,
			};
		}),
	};
}

export const aiRoutingProcedures = {
	get: protectedProcedure
		.route({
			method: "GET",
			path: "/ai/routing",
			tags: ["AI"],
			operationId: "getAiRouting",
			summary: "Get where AI work goes, your privacy mode and this month's estimated spend",
		})
		.input(z.object({ recheck: z.boolean().optional() }).default({}))
		.output(routingSchema)
		.handler(({ context, input }) => readRouting(context.user.id, input.recheck)),

	costs: protectedProcedure
		.route({
			method: "GET",
			path: "/ai/costs",
			tags: ["AI"],
			operationId: "getAiCosts",
			summary: "Get your estimated AI cost by month, feature and model for the last six months",
		})
		.input(z.object({}).default({}))
		.output(
			z.array(
				z.object({
					month: z.string(),
					action: aiActionSchema,
					provider: z.string(),
					model: z.string(),
					isLocal: z.boolean(),
					requests: z.number().int(),
					inputTokens: z.number().int(),
					outputTokens: z.number().int(),
					costMicros: z.number().int(),
					/** Requests to an outside provider with no price here, which the cost leaves out. */
					unpriced: z.number().int(),
				}),
			),
		)
		.handler(({ context }) => aiCostReport(context.user.id)),

	set: protectedProcedure
		.route({
			method: "PUT",
			path: "/ai/routing",
			tags: ["AI"],
			operationId: "setAiRouting",
			summary: "Set your AI privacy mode and monthly spending cap",
		})
		.input(
			z.strictObject({
				privacyMode: z.enum(["standard", "local-only"]),
				/** US dollars. Null removes your own cap; the operator's still applies. */
				monthlyCapUsd: z.number().nonnegative().max(100_000).nullable(),
			}),
		)
		.output(routingSchema)
		.handler(async ({ context, input }) => {
			await saveAiPreference(context.user.id, {
				privacyMode: input.privacyMode,
				monthlyCapMicros: input.monthlyCapUsd === null ? null : Math.round(input.monthlyCapUsd * 1_000_000),
			});
			return readRouting(context.user.id);
		}),
};
