import { z } from "zod";
import {
	contactFlagSchema,
	idInputSchema,
	readinessOverviewSchema,
	skillResourceInputSchema,
} from "@reactive-resume/schema/workspace";
import { protectedProcedure } from "../../context";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { readinessService } from "./service";

const tags = ["Readiness"];

export const readinessRouter = {
	overview: protectedProcedure
		.route({ method: "GET", path: "/readiness", tags, summary: "Applications, dates and gaps from your records" })
		.input(z.strictObject({}).optional())
		.output(readinessOverviewSchema)
		.handler(({ context }) => readinessService.overview(context.user.id)),
	addResource: protectedProcedure
		.route({ method: "POST", path: "/readiness/resources", tags, summary: "Keep a learning link for a gap" })
		.input(skillResourceInputSchema)
		.use(resumeMutationRateLimit)
		.output(z.void())
		.handler(({ context, input }) => readinessService.addResource(context.user.id, input)),
	setResourceDone: protectedProcedure
		.route({ method: "PUT", path: "/readiness/resources/done", tags, summary: "Mark a learning link done" })
		.input(contactFlagSchema)
		.output(z.void())
		.handler(({ context, input }) => readinessService.setResourceDone(context.user.id, input.id, input.value)),
	deleteResource: protectedProcedure
		.route({ method: "DELETE", path: "/readiness/resources/{id}", tags, summary: "Remove a learning link" })
		.input(idInputSchema)
		.output(z.void())
		.handler(({ context, input }) => readinessService.deleteResource(context.user.id, input.id)),
};
