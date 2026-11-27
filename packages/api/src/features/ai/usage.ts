import type { AIProvider } from "@reactive-resume/ai/types";
import type { DbOrTx } from "@reactive-resume/db/client";
import type { AiAction, AiUsageSummary } from "@reactive-resume/schema/ai-usage";
import { AsyncLocalStorage } from "node:async_hooks";
import { ORPCError } from "@orpc/client";
import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { aiPolicyForAction } from "@reactive-resume/ai/task-policy";
import { db } from "@reactive-resume/db/client";
import { aiRequest, user } from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { generateId } from "@reactive-resume/utils/string";
import { assertProviderAvailable } from "../ai-providers/identity";
import { entitlementsForUser } from "../billing/service";
import { lockUser } from "../documents/ownership";
import { assertWithinCredits } from "./credits";
import { aiPrice, assertWithinAiPolicy, costMicros } from "./routing";
import { aiTransport } from "./url-policy";

export type AiUsage = {
	userId: string;
	operationId: string;
	action: AiAction;
	providerId: string;
	label: string;
	check?: ((reader: DbOrTx) => Promise<void>) | undefined;
};

/** Created only by authenticated server callers, before selecting an inference model. */
export function createAiUsage(
	userId: string,
	action: AiAction,
	provider: { id: string; label: string },
	check?: AiUsage["check"],
): AiUsage {
	return {
		userId,
		operationId: generateId(),
		action,
		providerId: provider.id,
		label: provider.label,
		check,
	};
}

/**
 * The single server-side entitlement predicate for model requests (D-024, amended by D-026).
 *
 * - **Atomic:** callers run it under the account's lock (`reserveAiRequest`), before the request is recorded and
 *   sent, so concurrent requests cannot both pass the last slot.
 * - **The window is the calendar week in UTC** (Monday 00:00 to Monday 00:00 UTC), not the account's time zone. The
 *   time zone is an editable profile setting; counting by it would let a person gain a fresh window by changing it near
 *   a week boundary. The usage meter in Settings still shows the account's own week, so near the boundary the two can
 *   differ by up to a day.
 * - **What counts:** every model request that was reserved, including ones that then failed, were cancelled or were
 *   retried by the SDK (each is a real provider call). Provider connection tests are exempt, and so is reading a
 *   search sentence with the operator's local model: it costs nothing, is never refused and is rate limited.
 * - **0 means no limit.** This is an operator safeguard against runaway use, not a subscription entitlement; plans
 *   (`entitlementsFor`) supply the number per account and fall back to `AI_REQUESTS_PER_WEEK`.
 */
export async function assertWithinAiAllowance(
	tx: DbOrTx,
	userId: string,
	action: AiAction,
	allowance: number = env.AI_REQUESTS_PER_WEEK,
	now = new Date(),
) {
	if (!allowance || allowance <= 0 || action === "provider-test") return;
	const [used] = await tx
		.select({ requests: count() })
		.from(aiRequest)
		.where(
			and(
				eq(aiRequest.userId, userId),
				sql`${aiRequest.createdAt} >= date_trunc('week', ${now.toISOString()}::timestamptz at time zone 'UTC') at time zone 'UTC'`,
				sql`${aiRequest.action} not in ('provider-test', 'query-understanding')`,
			),
		);
	if ((used?.requests ?? 0) >= allowance)
		throw new ORPCError("TOO_MANY_REQUESTS", {
			message: "You've used this week's AI allowance. It resets on Monday (UTC).",
			data: { reason: "ai-allowance", allowance },
		});
}

type Reservation = {
	userId: string;
	operationId: string;
	action: AiAction;
	providerId: string;
	label: string;
	check?: AiUsage["check"];
};

/**
 * Lock the account, enforce the allowance and the caller's checks, and record the request before any I/O. Everything
 * happens in one transaction, so two concurrent requests are serialized and the allowance is exact.
 */
export async function reserveAiRequest(
	usage: Reservation,
	provider: string,
	model: string,
	options: {
		signal?: AbortSignal | undefined;
		allowance?: number | undefined;
		/** Where the request is going and how much it carries, for privacy mode and the spending cap. */
		destination?: { url: string; inputChars: number } | undefined;
	} = {},
) {
	const id = generateId();
	await db.transaction(async (tx) => {
		await lockUser(tx, usage.userId);
		// The account's own entitlement (its plan, or the operator's default), unless a caller fixes the number.
		// With no operator number set at all, no plan can change the answer: skip the subscription read.
		const needsPlan = Boolean(env.AI_REQUESTS_PER_WEEK) || env.AI_REQUESTS_PER_WEEK_EXTENDED != null;
		const allowance =
			options.allowance ?? (needsPlan ? (await entitlementsForUser(tx, usage.userId)).aiRequestsPerWeek : 0);
		await assertWithinAiAllowance(tx, usage.userId, usage.action, allowance);
		await usage.check?.(tx);
		await assertProviderAvailable({ id: usage.providerId, userId: usage.userId }, tx, usage.action === "provider-test");
		// A caller that cannot name a destination is treated as remote.
		const policy = await assertWithinAiPolicy(tx, {
			userId: usage.userId,
			action: usage.action,
			provider,
			model,
			url: options.destination?.url ?? "",
			inputChars: options.destination?.inputChars ?? 0,
		});
		await assertWithinCredits(tx, usage.userId, usage.action, policy.isLocal);
		options.signal?.throwIfAborted();
		// Reserve before I/O so failed/cancelled attempts survive. A crash here can leave delivery unknown.
		await tx.insert(aiRequest).values({
			id,
			userId: usage.userId,
			operationId: usage.operationId,
			action: usage.action,
			providerId: usage.providerId,
			label: usage.label,
			provider,
			model,
			isLocal: policy.isLocal,
			costMicros: policy.costMicros,
		});
	});
	return id;
}

/** Lets the model middleware learn which row the transport wrote for its own call. */
export const aiRequestTrace = new AsyncLocalStorage<{ id?: string }>();

// An operator who sets this (slow local inference) keeps one deadline for everything; otherwise each task has its own.
const OPERATOR_TIMEOUT = Boolean(process.env.AI_REQUEST_TIMEOUT_MS?.trim());

/** Aborts if the provider has not started answering in time. A reply already streaming is left alone. */
async function answerWithin(
	timeoutMs: number,
	signal: AbortSignal | null | undefined,
	send: typeof fetch,
	input: Parameters<typeof fetch>[0],
	init: RequestInit | undefined,
) {
	const deadline = new AbortController();
	const timer = setTimeout(
		() => deadline.abort(new DOMException("The AI provider took too long to answer.", "TimeoutError")),
		timeoutMs,
	);
	try {
		return await send(input, {
			...init,
			signal: signal ? AbortSignal.any([signal, deadline.signal]) : deadline.signal,
		});
	} finally {
		clearTimeout(timer);
	}
}

/** Each SDK retry/tool step enters here once; consuming or replaying a stream never does. */
export function aiUsageTransport(usage: AiUsage, provider: AIProvider, model: string): { fetch: typeof fetch } {
	const transport = aiTransport().fetch ?? fetch;
	return {
		fetch: async (input, init) => {
			const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
			signal?.throwIfAborted();
			const id = await reserveAiRequest(usage, provider, model, {
				signal,
				destination: {
					url: input instanceof Request ? input.url : String(input),
					inputChars: typeof init?.body === "string" ? init.body.length : 0,
				},
			});
			const trace = aiRequestTrace.getStore();
			if (trace) trace.id = id;
			const response = OPERATOR_TIMEOUT
				? await transport(input, init)
				: await answerWithin(aiPolicyForAction(usage.action).timeoutMs, signal, transport, input, init);
			// A request the provider rejected outright is not billed, so it should not use up the cap.
			if (response.status >= 400 && response.status < 500)
				await db.update(aiRequest).set({ costMicros: 0 }).where(eq(aiRequest.id, id));
			return response;
		},
	};
}

/** Real token counts replace the estimate. Metering never fails the request it measures. */
export async function recordAiTokens(id: string, inputTokens: number | undefined, outputTokens: number | undefined) {
	if (inputTokens === undefined && outputTokens === undefined) return;
	try {
		const [row] = await db
			.select({ provider: aiRequest.provider, model: aiRequest.model, isLocal: aiRequest.isLocal })
			.from(aiRequest)
			.where(eq(aiRequest.id, id));
		if (!row) return;
		const price = row.isLocal ? null : aiPrice(row.provider, row.model);
		await db
			.update(aiRequest)
			.set({
				inputTokens: inputTokens ?? null,
				outputTokens: outputTokens ?? null,
				// Keep the estimate when a count is missing: it is the cautious number.
				...(price && inputTokens !== undefined && outputTokens !== undefined
					? { costMicros: costMicros(price, inputTokens, outputTokens) }
					: {}),
			})
			.where(eq(aiRequest.id, id));
	} catch (error) {
		console.error("AI usage metering failed", error instanceof Error ? error.name : "unknown");
	}
}

/** A client may refer to a real request source; its account, action and model stay server-owned. */
export async function assertAiOperations(
	userId: string,
	operationIds: readonly string[],
	actions: readonly AiAction[],
	reader: DbOrTx,
) {
	const ids = [...new Set(operationIds)];
	if (!ids.length) return;
	const rows = await reader
		.selectDistinct({ id: aiRequest.operationId })
		.from(aiRequest)
		.where(
			and(eq(aiRequest.userId, userId), inArray(aiRequest.operationId, ids), inArray(aiRequest.action, [...actions])),
		);
	if (rows.length !== ids.length)
		throw new ORPCError("BAD_REQUEST", { message: "The AI request source is unavailable for this result." });
}

const selection = () => ({
	providerId: aiRequest.providerId,
	label: aiRequest.label,
	provider: aiRequest.provider,
	model: aiRequest.model,
});

export async function readAiUsages(userId: string, operationIds: readonly string[], reader: DbOrTx = db) {
	const summaries = new Map<string, AiUsageSummary>();
	if (!operationIds.length) return summaries;
	const rows = await reader
		.select({ operationId: aiRequest.operationId, ...selection(), requests: count() })
		.from(aiRequest)
		.where(and(eq(aiRequest.userId, userId), inArray(aiRequest.operationId, [...new Set(operationIds)])))
		.groupBy(aiRequest.operationId, aiRequest.providerId, aiRequest.label, aiRequest.provider, aiRequest.model);
	for (const { operationId, requests, ...model } of rows) {
		const summary = summaries.get(operationId) ?? { requests: 0, models: [] };
		summary.requests += requests;
		summary.models.push(model);
		summaries.set(operationId, summary);
	}
	return summaries;
}

export function combineAiUsage(summaries: Iterable<AiUsageSummary>): AiUsageSummary | null {
	const rows = [...summaries];
	if (!rows.length) return null;
	return {
		requests: rows.reduce((sum, row) => sum + row.requests, 0),
		models: [...new Map(rows.flatMap((row) => row.models).map((model) => [JSON.stringify(model), model])).values()],
	};
}

export async function readAiUsage(
	userId: string,
	operationIds: readonly string[],
	reader: DbOrTx = db,
): Promise<AiUsageSummary | null> {
	return combineAiUsage((await readAiUsages(userId, operationIds, reader)).values());
}

export async function readWeeklyAiUsage(userId: string, now = new Date(), includeWebSearch = false) {
	const [owner] = await db.select({ timezone: user.timezone }).from(user).where(eq(user.id, userId));
	if (!owner) throw new ORPCError("NOT_FOUND");
	const timezone = owner.timezone ?? "UTC";
	// PostgreSQL calendar arithmetic preserves local Monday boundaries through DST changes.
	const bounds = await db.execute<{ start: string | Date; end: string | Date }>(sql`select
		date_trunc('week', ${now.toISOString()}::timestamptz at time zone ${timezone}) at time zone ${timezone} as start,
		(date_trunc('week', ${now.toISOString()}::timestamptz at time zone ${timezone}) + interval '1 week') at time zone ${timezone} as end`);
	const boundary = bounds.rows[0];
	if (!boundary) throw new Error("AI_USAGE_WEEK_UNAVAILABLE");
	const range = { start: new Date(boundary.start), end: new Date(boundary.end) };
	// Older clients have a closed action map; current clients opt into the distinct search action.
	const action = includeWebSearch
		? aiRequest.action
		: sql<AiAction>`case when ${aiRequest.action} in ('web-search', 'query-understanding') then 'assistant' else ${aiRequest.action} end`;
	const groups = await db
		.select({ action, ...selection(), requests: count() })
		.from(aiRequest)
		.where(and(eq(aiRequest.userId, userId), gte(aiRequest.createdAt, range.start), lt(aiRequest.createdAt, range.end)))
		.groupBy(action, aiRequest.providerId, aiRequest.label, aiRequest.provider, aiRequest.model)
		.orderBy(aiRequest.label, action, aiRequest.model);
	return { ...range, timezone, requests: groups.reduce((sum, row) => sum + row.requests, 0), groups };
}
