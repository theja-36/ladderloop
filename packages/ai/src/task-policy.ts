/**
 * Per-task model policy (docs/strategy/ai-architecture.md). It says where each kind of work belongs, how long it may
 * take, how much it may send, and what happens when the model is not available. It names no provider or model.
 */
import type { AiAction } from "@reactive-resume/schema/ai-usage";

export type AiTaskClass =
	| "classification"
	| "extraction"
	| "summary"
	| "query-understanding"
	| "realtime-assist"
	| "tailoring"
	| "final-analysis"
	| "complex-review";

/** "local" work is cheap and low-risk; "paid" work is worth a stronger model. It is intent, not a guarantee. */
export type AiTier = "local" | "paid";

export type AiTaskPolicy = {
	tier: AiTier;
	/** How long to wait for the provider to start answering. */
	timeoutMs: number;
	/** Used to estimate cost before a request; providers keep their own output limits. */
	expectedOutputTokens: number;
	/** The most input this kind of work should send; also bounds the cost estimate. */
	maxInputChars: number;
	/** What the person gets without a model: a rules-based result, or an honest "unavailable". */
	withoutModel: "rules" | "unavailable";
};

const policy = (
	tier: AiTier,
	timeoutMs: number,
	expectedOutputTokens: number,
	maxInputChars: number,
	withoutModel: AiTaskPolicy["withoutModel"] = "unavailable",
): AiTaskPolicy => ({ tier, timeoutMs, expectedOutputTokens, maxInputChars, withoutModel });

export const AI_TASK_POLICY: Record<AiTaskClass, AiTaskPolicy> = {
	classification: policy("local", 30_000, 400, 20_000),
	extraction: policy("local", 120_000, 4_000, 100_000),
	summary: policy("local", 90_000, 1_500, 40_000),
	"query-understanding": policy("local", 8_000, 300, 500, "rules"),
	"realtime-assist": policy("local", 45_000, 500, 14_000),
	tailoring: policy("paid", 180_000, 3_000, 60_000),
	"final-analysis": policy("paid", 180_000, 3_000, 60_000, "rules"),
	"complex-review": policy("paid", 300_000, 4_000, 120_000),
};

export const AI_ACTION_TASK: Record<AiAction, AiTaskClass> = {
	"provider-test": "classification",
	"import-pdf": "extraction",
	"import-docx": "extraction",
	"parse-posting": "extraction",
	"autofill-posting": "extraction",
	"web-search": "summary",
	briefing: "summary",
	"role-suggestions": "classification",
	"query-understanding": "query-understanding",
	improve: "realtime-assist",
	reply: "realtime-assist",
	transcription: "realtime-assist",
	speech: "realtime-assist",
	"tailor-resume": "tailoring",
	"draft-message": "tailoring",
	"draft-letter": "tailoring",
	answer: "tailoring",
	"match-score": "final-analysis",
	fit: "final-analysis",
	"writing-review": "final-analysis",
	practice: "complex-review",
	debrief: "complex-review",
	assistant: "complex-review",
	"career-chat": "complex-review",
};

export const aiPolicyForAction = (action: AiAction) => AI_TASK_POLICY[AI_ACTION_TASK[action]];

/** "local-only": no model request may leave for anywhere except the endpoint the operator declared local. */
export type AiPrivacyMode = "standard" | "local-only";

export type AiRouteReason =
	| "local-not-configured"
	| "local-unreachable"
	| "local-model-missing"
	| "no-connection"
	| "privacy-local-only";

export type AiRoute =
	| { available: true; route: "local" | "connection" }
	| { available: false; route: "rules" | "none"; reason: AiRouteReason };

export type AiRouteInput = {
	privacyMode: AiPrivacyMode;
	local: "ready" | "not-configured" | "unreachable" | "model-missing";
	/** The connection a person-initiated action would use, if they have a working one. */
	connection: "none" | "local" | "remote";
};

const LOCAL_REASON = {
	"not-configured": "local-not-configured",
	unreachable: "local-unreachable",
	"model-missing": "local-model-missing",
} as const;

/**
 * Where one kind of work would go right now. Two rules never bend: query understanding uses the local model or rules,
 * never a paid one; and nothing falls back to a recipient the person did not choose.
 */
export function planAiTask(task: AiTaskClass, input: AiRouteInput): AiRoute {
	const without = AI_TASK_POLICY[task].withoutModel === "rules" ? "rules" : "none";
	if (task === "query-understanding")
		return input.local === "ready"
			? { available: true, route: "local" }
			: { available: false, route: without, reason: LOCAL_REASON[input.local] };

	if (input.connection === "none") return { available: false, route: without, reason: "no-connection" };
	if (input.connection === "local") return { available: true, route: "local" };
	if (input.privacyMode === "local-only") return { available: false, route: without, reason: "privacy-local-only" };
	return { available: true, route: "connection" };
}
