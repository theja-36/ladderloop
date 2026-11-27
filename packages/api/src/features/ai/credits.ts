import type { AiTaskClass } from "@reactive-resume/ai/task-policy";
/**
 * Monthly credits (D-054): each model request is weighted by how costly its kind of work is. The operator sets the
 * number; unset means no credit limit. Credits are not money and no price is shown. Requests answered by the
 * operator's local model, and connection tests, use none.
 */
import type { DbOrTx } from "@reactive-resume/db/client";
import type { AiAction } from "@reactive-resume/schema/ai-usage";
import type { CreditSummary } from "@reactive-resume/schema/workspace";
import { ORPCError } from "@orpc/client";
import { and, count, eq, gte, lt } from "drizzle-orm";
import { AI_ACTION_TASK } from "@reactive-resume/ai/task-policy";
import { db } from "@reactive-resume/db/client";
import { aiRequest } from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";

export type CreditCategory = "light" | "standard" | "heavy";

export const CREDIT_WEIGHTS: Record<CreditCategory, number> = { light: 1, standard: 3, heavy: 6 };

const TASK_CATEGORY: Record<AiTaskClass, CreditCategory> = {
	classification: "light",
	"query-understanding": "light",
	"realtime-assist": "light",
	summary: "light",
	extraction: "standard",
	tailoring: "standard",
	"final-analysis": "standard",
	"complex-review": "heavy",
};

export const creditCategory = (action: AiAction) => TASK_CATEGORY[AI_ACTION_TASK[action]];

export const creditsFor = (action: AiAction, isLocal: boolean) =>
	isLocal || action === "provider-test" ? 0 : CREDIT_WEIGHTS[creditCategory(action)];

/** The calendar month in UTC, so changing a profile time zone can't start a new one early. */
export const creditMonth = (now: Date) => ({
	start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
	end: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
});

function usedThisMonth(reader: DbOrTx, userId: string, now: Date) {
	const { start, end } = creditMonth(now);
	return reader
		.select({ action: aiRequest.action, requests: count() })
		.from(aiRequest)
		.where(
			and(
				eq(aiRequest.userId, userId),
				eq(aiRequest.isLocal, false),
				gte(aiRequest.createdAt, start),
				lt(aiRequest.createdAt, end),
			),
		)
		.groupBy(aiRequest.action);
}

const total = (rows: { action: string; requests: number }[]) =>
	rows.reduce((sum, row) => sum + row.requests * creditsFor(row.action as AiAction, false), 0);

/** Run under the account lock, before the request is recorded and sent. */
export async function assertWithinCredits(
	tx: DbOrTx,
	userId: string,
	action: AiAction,
	isLocal: boolean,
	now = new Date(),
) {
	const allowance = env.AI_CREDITS_PER_MONTH;
	const cost = creditsFor(action, isLocal);
	if (!allowance || allowance <= 0 || cost === 0) return;
	if (total(await usedThisMonth(tx, userId, now)) + cost > allowance)
		throw new ORPCError("TOO_MANY_REQUESTS", {
			message: "This would pass your monthly AI credits. They reset on the first of the month (UTC).",
			data: { reason: "ai-credits", allowance },
		});
}

export async function readCredits(userId: string, now = new Date()): Promise<CreditSummary> {
	const rows = await usedThisMonth(db, userId, now);
	return {
		allowance: env.AI_CREDITS_PER_MONTH > 0 ? env.AI_CREDITS_PER_MONTH : null,
		used: total(rows),
		resetsAt: creditMonth(now).end.toISOString(),
		categories: (["light", "standard", "heavy"] as const).map((category) => {
			const requests = rows
				.filter((row) => row.action !== "provider-test" && creditCategory(row.action as AiAction) === category)
				.reduce((sum, row) => sum + row.requests, 0);
			return { category, weight: CREDIT_WEIGHTS[category], requests, credits: requests * CREDIT_WEIGHTS[category] };
		}),
	};
}
