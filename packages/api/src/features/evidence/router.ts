import { z } from "zod";
import {
	evidenceOverviewSchema,
	idInputSchema,
	readRepositorySchema,
	repositoryInputSchema,
	repositorySchema,
} from "@reactive-resume/schema/workspace";
import { protectedProcedure } from "../../context";
import { githubReadRateLimit, resumeMutationRateLimit } from "../../middleware/rate-limit";
import { evidenceService } from "./service";

const tags = ["Project evidence"];

export const evidenceRouter = {
	overview: protectedProcedure
		.route({ method: "GET", path: "/evidence/repositories", tags, summary: "List your repository evidence" })
		.input(z.strictObject({}).optional())
		.output(evidenceOverviewSchema)
		.handler(({ context }) => evidenceService.overview(context.user.id)),
	save: protectedProcedure
		.route({ method: "PUT", path: "/evidence/repositories", tags, summary: "Save repository details you provide" })
		.input(repositoryInputSchema)
		.use(resumeMutationRateLimit)
		.output(repositorySchema)
		.handler(({ context, input }) => evidenceService.save(context.user.id, input)),
	read: protectedProcedure
		.route({ method: "POST", path: "/evidence/repositories/read", tags, summary: "Read one public repository" })
		.input(readRepositorySchema)
		.use(githubReadRateLimit)
		.output(repositorySchema)
		.handler(({ context, input }) => evidenceService.readFromGithub(context.user.id, input.url)),
	delete: protectedProcedure
		.route({ method: "DELETE", path: "/evidence/repositories/{id}", tags, summary: "Delete repository evidence" })
		.input(idInputSchema)
		.output(z.void())
		.handler(({ context, input }) => evidenceService.delete(context.user.id, input.id)),
};
