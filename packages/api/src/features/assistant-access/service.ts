import type { AssistantActivity, AssistantPolicy } from "@reactive-resume/schema/assistant-access";
import { and, desc, eq, lt } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as schema from "@reactive-resume/db/schema";
import {
	ASSISTANT_ACTIVITY_DAYS,
	assistantPolicySchema,
	DEFAULT_ASSISTANT_POLICY,
} from "@reactive-resume/schema/assistant-access";

async function policy(userId: string): Promise<AssistantPolicy> {
	const [row] = await db.select().from(schema.assistantPolicy).where(eq(schema.assistantPolicy.userId, userId));
	if (!row) return DEFAULT_ASSISTANT_POLICY;
	const saved = assistantPolicySchema.safeParse(row.policy);
	// A stored policy this version can't read grants nothing beyond reading, rather than falling back to defaults.
	return saved.success ? saved.data : { ...DEFAULT_ASSISTANT_POLICY, write: false };
}

async function save(userId: string, next: AssistantPolicy) {
	await db
		.insert(schema.assistantPolicy)
		.values({ userId, policy: next })
		.onConflictDoUpdate({ target: schema.assistantPolicy.userId, set: { policy: next, updatedAt: new Date() } });
}

async function record(userId: string, entry: Pick<AssistantActivity, "name" | "category" | "outcome" | "method">) {
	await db.insert(schema.assistantActivity).values({ userId, ...entry });
}

async function activity(userId: string, now = new Date()) {
	const cutoff = new Date(now.getTime() - ASSISTANT_ACTIVITY_DAYS * 86_400_000);
	await db
		.delete(schema.assistantActivity)
		.where(and(eq(schema.assistantActivity.userId, userId), lt(schema.assistantActivity.createdAt, cutoff)));
	const rows = await db
		.select()
		.from(schema.assistantActivity)
		.where(eq(schema.assistantActivity.userId, userId))
		.orderBy(desc(schema.assistantActivity.createdAt))
		.limit(100);
	return rows.map(({ userId: _owner, ...row }): AssistantActivity => row);
}

async function clear(userId: string) {
	await db.delete(schema.assistantActivity).where(eq(schema.assistantActivity.userId, userId));
}

export const assistantAccess = { policy, save, record, activity, clear };
