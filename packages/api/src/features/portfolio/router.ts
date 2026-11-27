import { z } from "zod";
import { portfolioDataSchema, portfolioGenerateSchema, portfolioSchema } from "@reactive-resume/schema/workspace";
import { protectedProcedure } from "../../context";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { portfolioService } from "./service";

const tags = ["Portfolio"];

export const portfolioRouter = {
	read: protectedProcedure
		.route({ method: "GET", path: "/portfolio", tags, summary: "Read your private portfolio" })
		.input(z.strictObject({}).optional())
		.output(portfolioSchema)
		.handler(({ context }) => portfolioService.read(context.user.id)),
	generate: protectedProcedure
		.route({ method: "POST", path: "/portfolio/generate", tags, summary: "Lay out chosen facts and projects" })
		.input(portfolioGenerateSchema)
		.use(resumeMutationRateLimit)
		.output(portfolioSchema)
		.handler(({ context, input }) => portfolioService.generate(context.user.id, input)),
	save: protectedProcedure
		.route({ method: "PUT", path: "/portfolio", tags, summary: "Save your edits" })
		.input(portfolioDataSchema)
		.use(resumeMutationRateLimit)
		.output(portfolioSchema)
		.handler(({ context, input }) => portfolioService.save(context.user.id, input)),
	delete: protectedProcedure
		.route({ method: "DELETE", path: "/portfolio", tags, summary: "Delete your portfolio" })
		.input(z.strictObject({}).optional())
		.output(z.void())
		.handler(({ context }) => portfolioService.delete(context.user.id)),
};
