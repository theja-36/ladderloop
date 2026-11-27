import { z } from "zod";
import {
	guideNextSchema,
	guideReadinessSchema,
	guideRuleSchema,
	guideScopeSchema,
} from "@reactive-resume/schema/guide";
import { protectedProcedure } from "../../context";
import { guideService } from "./service";

export const guideRouter = {
	readiness: protectedProcedure
		.route({ method: "GET", path: "/guide/readiness/{applicationId}", tags: ["Guide"], summary: "Check readiness" })
		.input(z.strictObject({ applicationId: guideScopeSchema }))
		.output(guideReadinessSchema)
		.handler(({ context, input }) => guideService.readiness(context.user.id, input.applicationId)),
	next: protectedProcedure
		.route({ method: "GET", path: "/guide/next", tags: ["Guide"], summary: "Suggest one next step" })
		.input(z.strictObject({}).optional())
		.output(guideNextSchema)
		.handler(({ context }) => guideService.next(context.user.id)),
	dismiss: protectedProcedure
		.route({ method: "POST", path: "/guide/dismissals", tags: ["Guide"], summary: "Set a suggestion aside" })
		.input(z.strictObject({ scope: guideScopeSchema, rule: guideRuleSchema }))
		.output(z.void())
		.handler(({ context, input }) => guideService.dismiss(context.user.id, input.scope, input.rule)),
	restore: protectedProcedure
		.route({ method: "DELETE", path: "/guide/dismissals", tags: ["Guide"], summary: "Bring a suggestion back" })
		.input(z.strictObject({ scope: guideScopeSchema, rule: guideRuleSchema }))
		.output(z.void())
		.handler(({ context, input }) => guideService.restore(context.user.id, input.scope, input.rule)),
};
