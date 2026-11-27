import type { AiAction } from "@reactive-resume/schema/ai-usage";
import * as pg from "drizzle-orm/pg-core";
import { generateId } from "@reactive-resume/utils/string";
import { user } from "./auth";

/**
 * Inference transport attempts, including failures. Counts and estimates only: never prompts, document text,
 * answers or credentials.
 */
export const aiRequest = pg.pgTable(
	"ai_request",
	{
		id: pg.text("id").primaryKey().$defaultFn(generateId),
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		operationId: pg.text("operation_id").notNull(),
		action: pg.text("action").$type<AiAction>().notNull(),
		// Connection snapshots survive removal or edits of a saved provider.
		providerId: pg.text("provider_id").notNull(),
		label: pg.text("label").notNull(),
		provider: pg.text("provider").notNull(),
		model: pg.text("model").notNull(),
		/** Sent to the endpoint the operator declared local, so it carries no cost estimate. */
		isLocal: pg.boolean("is_local").notNull().default(false),
		/** As the provider reported them; null when it reported none. */
		inputTokens: pg.integer("input_tokens"),
		outputTokens: pg.integer("output_tokens"),
		/** Millionths of a US dollar from the operator's price list: an estimate, not a bill. Null with no price. */
		costMicros: pg.bigint("cost_micros", { mode: "number" }),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [pg.index().on(t.userId, t.createdAt), pg.index().on(t.userId, t.operationId)],
);

/** One person's own limits on model requests. No row means the operator's defaults. */
export const aiPreference = pg.pgTable("ai_preference", {
	userId: pg
		.text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	privacyMode: pg.text("privacy_mode").$type<"standard" | "local-only">().notNull().default("standard"),
	/** Null: no cap of their own. The operator's cap, if any, still applies. */
	monthlyCapMicros: pg.bigint("monthly_cap_micros", { mode: "number" }),
	updatedAt: pg.timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
