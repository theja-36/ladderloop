import { describe, expect, it } from "vite-plus/test";
import { aiActionSchema } from "@reactive-resume/schema/ai-usage";
import { AI_ACTION_TASK, AI_TASK_POLICY, aiPolicyForAction, planAiTask, type AiRouteInput } from "./task-policy";

const input = (over: Partial<AiRouteInput> = {}): AiRouteInput => ({
	privacyMode: "standard",
	local: "not-configured",
	connection: "none",
	...over,
});

describe("task policy", () => {
	it("covers every recorded action", () => {
		for (const action of aiActionSchema.options) {
			expect(AI_TASK_POLICY[AI_ACTION_TASK[action]], action).toBeDefined();
			expect(aiPolicyForAction(action).timeoutMs).toBeGreaterThan(0);
		}
	});

	it("reserves paid-class work for tailoring, final analysis and complex review", () => {
		const paid = Object.entries(AI_TASK_POLICY)
			.filter(([, value]) => value.tier === "paid")
			.map(([task]) => task);
		expect(paid.sort()).toEqual(["complex-review", "final-analysis", "tailoring"]);
	});

	it("never sends query understanding to a paid connection", () => {
		expect(planAiTask("query-understanding", input({ connection: "remote" }))).toEqual({
			available: false,
			route: "rules",
			reason: "local-not-configured",
		});
		expect(planAiTask("query-understanding", input({ local: "ready", connection: "remote" }))).toEqual({
			available: true,
			route: "local",
		});
	});

	it("says why the local model cannot be used", () => {
		for (const [local, reason] of [
			["unreachable", "local-unreachable"],
			["model-missing", "local-model-missing"],
		] as const)
			expect(planAiTask("query-understanding", input({ local }))).toMatchObject({ reason });
	});

	it("does not use a remote connection in local-only mode, and does not switch to another one", () => {
		expect(planAiTask("tailoring", input({ privacyMode: "local-only", local: "ready", connection: "remote" }))).toEqual(
			{ available: false, route: "none", reason: "privacy-local-only" },
		);
		expect(planAiTask("tailoring", input({ privacyMode: "local-only", connection: "local" }))).toEqual({
			available: true,
			route: "local",
		});
	});

	it("offers rules where rules exist and says unavailable where they do not", () => {
		expect(planAiTask("final-analysis", input())).toMatchObject({ route: "rules", reason: "no-connection" });
		expect(planAiTask("tailoring", input())).toMatchObject({ route: "none", reason: "no-connection" });
	});
});
