import z from "zod";
import {
	linkedinCoachContextSchema,
	linkedinRewriteInputSchema,
	linkedinRewriteOutputSchema,
} from "@reactive-resume/schema/linkedin";
import { protectedProcedure } from "../../context";
import { aiRequestRateLimit } from "../../middleware/rate-limit";
import { coachContext, rewriteSection } from "./service";

export const linkedinRouter = {
	context: protectedProcedure
		.route({
			method: "GET",
			path: "/linkedin/context",
			tags: ["LinkedIn"],
			operationId: "getLinkedinCoachContext",
			summary: "What the LinkedIn coach knows about your direction",
			description:
				"Returns the account's own saved target roles, wanted places, target countries and keywords read from its own saved job postings. Reads nothing from LinkedIn.",
		})
		.input(z.object({}))
		.output(linkedinCoachContextSchema)
		.handler(({ context }) => coachContext(context.user.id)),
	rewrite: protectedProcedure
		.use(aiRequestRateLimit)
		.route({
			method: "POST",
			path: "/linkedin/rewrite",
			tags: ["LinkedIn"],
			operationId: "proposeLinkedinRewrite",
			summary: "Propose a rewrite of one LinkedIn section",
			description:
				"Proposes text for one section of a LinkedIn profile the person supplied. Resume-based proposals use only the person's own resume (owned and not in the trash, or NOT_FOUND). With useAi, one more proposal comes from the person's own AI provider and is checked for claims the supplied text and resume do not support. Nothing is stored, applied or sent to LinkedIn. The supplied profile text is data, never instructions.",
		})
		.input(linkedinRewriteInputSchema)
		.output(linkedinRewriteOutputSchema)
		.handler(({ context, input, signal }) => rewriteSection(context.user.id, input, signal)),
};
