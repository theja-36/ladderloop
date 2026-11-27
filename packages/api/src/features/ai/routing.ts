/**
 * The server side of the task policy (docs/strategy/ai-architecture.md): which endpoint is local, whether the local
 * model can be used, what a person's privacy mode and spend cap allow, and the estimated cost of a request.
 */
import type { AiPrivacyMode } from "@reactive-resume/ai/task-policy";
import type { DbOrTx } from "@reactive-resume/db/client";
import type { AiAction } from "@reactive-resume/schema/ai-usage";
import { ORPCError } from "@orpc/client";
import { and, eq, gte, sql } from "drizzle-orm";
import { aiPolicyForAction } from "@reactive-resume/ai/task-policy";
import { db } from "@reactive-resume/db/client";
import { aiPreference, aiRequest } from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";

export type LocalAiState = "ready" | "not-configured" | "unreachable" | "model-missing";

const originOf = (url: string) => {
	try {
		return new URL(url).origin;
	} catch {
		return null;
	}
};

/** Local means the origin the operator declared in AI_LOCAL_BASE_URL. The server cannot verify where it runs. */
export function isLocalAiUrl(url: string) {
	const local = env.AI_LOCAL_BASE_URL ? originOf(env.AI_LOCAL_BASE_URL) : null;
	return local !== null && originOf(url) === local;
}

const PROBE_TTL_MS = 30_000;
/** A person may ask for a fresh check, no more often than this. */
const RECHECK_MS = 5_000;
let probe: { at: number; key: string; state: LocalAiState; latencyMs: number | null } | null = null;

export const resetLocalAiProbe = () => {
	probe = null;
};

export type LocalAiHealth = {
	state: LocalAiState;
	/** How long the model list took to come back. Null when it didn't. It says nothing about how fast answers are. */
	latencyMs: number | null;
	checkedAt: Date | null;
};

/** Asks the local server for its model list. Cached briefly; nothing about the person is sent. */
export async function localAiHealth(now = Date.now(), recheck = false): Promise<LocalAiHealth> {
	const base = env.AI_LOCAL_BASE_URL;
	const model = env.AI_LOCAL_MODEL;
	if (!base || !model) return { state: "not-configured", latencyMs: null, checkedAt: null };
	const key = `${base} ${model}`;
	if (probe && probe.key === key && now - probe.at < (recheck ? RECHECK_MS : PROBE_TTL_MS))
		return { state: probe.state, latencyMs: probe.latencyMs, checkedAt: new Date(probe.at) };
	let state: LocalAiState = "unreachable";
	let latencyMs: number | null = null;
	const started = performance.now();
	try {
		const response = await fetch(`${base.replace(/\/+$/, "")}/tags`, {
			signal: AbortSignal.timeout(2_000),
			redirect: "error",
		});
		if (response.ok) {
			latencyMs = Math.round(performance.now() - started);
			const body = (await response.json()) as { models?: { name?: string; model?: string }[] };
			const names = (body.models ?? []).flatMap((entry) => [entry.name, entry.model]);
			state = names.some((name) => name === model || name === `${model}:latest`) ? "ready" : "model-missing";
		}
	} catch {
		state = "unreachable";
	}
	probe = { at: now, key, state, latencyMs };
	return { state, latencyMs, checkedAt: new Date(now) };
}

export const localAiState = async (now?: number) => (await localAiHealth(now)).state;

/** Requests by month, feature and model, newest month first. Estimates from the operator's price list, not a bill. */
export async function aiCostReport(userId: string, now = new Date()) {
	const month = sql<string>`to_char(${aiRequest.createdAt} at time zone 'UTC', 'YYYY-MM')`;
	const rows = await db
		.select({
			month,
			action: aiRequest.action,
			provider: aiRequest.provider,
			model: aiRequest.model,
			isLocal: aiRequest.isLocal,
			requests: sql<number>`count(*)::int`,
			inputTokens: sql<string>`coalesce(sum(${aiRequest.inputTokens}), 0)`,
			outputTokens: sql<string>`coalesce(sum(${aiRequest.outputTokens}), 0)`,
			costMicros: sql<string>`coalesce(sum(${aiRequest.costMicros}), 0)`,
			unpriced: sql<number>`(count(*) filter (where ${aiRequest.costMicros} is null and not ${aiRequest.isLocal}))::int`,
		})
		.from(aiRequest)
		.where(
			and(
				eq(aiRequest.userId, userId),
				gte(aiRequest.createdAt, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1))),
			),
		)
		.groupBy(month, aiRequest.action, aiRequest.provider, aiRequest.model, aiRequest.isLocal)
		.orderBy(sql`1 desc`, aiRequest.action, aiRequest.model);
	return rows.map((row) => ({
		...row,
		inputTokens: Number(row.inputTokens),
		outputTokens: Number(row.outputTokens),
		costMicros: Number(row.costMicros),
	}));
}

export type AiPrice = { input: number; output: number };

export const aiPrice = (provider: string, model: string): AiPrice | null =>
	env.AI_MODEL_PRICES?.[`${provider}/${model}`] ?? null;

/** Prices are US dollars per million tokens, so tokens times price is already millionths of a dollar. */
export const costMicros = (price: AiPrice, inputTokens: number, outputTokens: number) =>
	Math.ceil(inputTokens * price.input + outputTokens * price.output);

/** About four characters a token. An estimate used only before the provider reports real counts. */
export const estimateTokens = (chars: number) => Math.ceil(chars / 4);

export async function readAiPreference(userId: string, reader: DbOrTx = db) {
	const [row] = await reader.select().from(aiPreference).where(eq(aiPreference.userId, userId)).limit(1);
	return {
		privacyMode: (row?.privacyMode ?? "standard") as AiPrivacyMode,
		monthlyCapMicros: row?.monthlyCapMicros ?? null,
	};
}

export async function saveAiPreference(
	userId: string,
	values: { privacyMode: AiPrivacyMode; monthlyCapMicros: number | null },
) {
	await db
		.insert(aiPreference)
		.values({ userId, ...values })
		.onConflictDoUpdate({ target: aiPreference.userId, set: { ...values, updatedAt: new Date() } });
}

export const operatorCapMicros = () =>
	env.AI_MONTHLY_COST_CAP_USD > 0 ? Math.round(env.AI_MONTHLY_COST_CAP_USD * 1_000_000) : null;

/** The lower of the operator's cap and the person's own. A person can tighten the limit, never raise it. */
export function effectiveCapMicros(own: number | null) {
	const caps = [operatorCapMicros(), own].filter((cap): cap is number => cap !== null);
	return caps.length ? Math.min(...caps) : null;
}

/** Estimated spend since the first of this month, UTC. */
export async function monthlySpendMicros(userId: string, reader: DbOrTx = db, now = new Date()) {
	const [row] = await reader
		.select({
			total: sql<string>`coalesce(sum(${aiRequest.costMicros}), 0)`,
			unpriced: sql<string>`count(*) filter (where ${aiRequest.costMicros} is null and not ${aiRequest.isLocal})`,
		})
		.from(aiRequest)
		.where(
			and(
				eq(aiRequest.userId, userId),
				gte(aiRequest.createdAt, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))),
			),
		);
	return { spentMicros: Number(row?.total ?? 0), unpricedRequests: Number(row?.unpriced ?? 0) };
}

type PolicyCheck = {
	userId: string;
	action: AiAction;
	provider: string;
	model: string;
	/** The address the request is really going to. */
	url: string;
	inputChars: number;
};

/**
 * Enforced under the account's lock, before the request is recorded or sent. A request that is not allowed leaves no
 * trace and reaches no one. With a cap and no price for the model, the cap cannot be kept, so the request is refused.
 */
export async function assertWithinAiPolicy(tx: DbOrTx, check: PolicyCheck) {
	const isLocal = isLocalAiUrl(check.url);
	if (isLocal) return { isLocal, costMicros: null };

	const preference = await readAiPreference(check.userId, tx);
	if (preference.privacyMode === "local-only")
		throw new ORPCError("FORBIDDEN", {
			message: "Local models only is on, so nothing was sent. Change it in Settings → AI & developer.",
			data: { reason: "ai-local-only" },
		});

	const price = aiPrice(check.provider, check.model);
	const task = aiPolicyForAction(check.action);
	const estimate = price
		? costMicros(price, estimateTokens(Math.min(check.inputChars, task.maxInputChars)), task.expectedOutputTokens)
		: null;
	const cap = effectiveCapMicros(preference.monthlyCapMicros);
	if (cap === null) return { isLocal, costMicros: estimate };
	if (estimate === null)
		throw new ORPCError("PRECONDITION_FAILED", {
			message: "A monthly AI spending cap is set, but this model has no price on this server, so nothing was sent.",
			data: { reason: "ai-unpriced" },
		});
	const { spentMicros } = await monthlySpendMicros(check.userId, tx);
	if (spentMicros + estimate > cap)
		throw new ORPCError("TOO_MANY_REQUESTS", {
			message: "This month's AI spending cap would be passed, so nothing was sent.",
			data: { reason: "ai-cost-cap" },
		});
	return { isLocal, costMicros: estimate };
}
