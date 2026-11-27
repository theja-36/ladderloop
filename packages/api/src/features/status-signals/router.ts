import { z } from "zod";
import {
	confirmSignalInputSchema,
	idInputSchema,
	pastedMessageInputSchema,
	pastedMessageResultSchema,
	statusSignalSchema,
} from "@reactive-resume/schema/workspace";
import { protectedProcedure } from "../../context";
import { statusSignalService } from "./service";

const tags = ["Application updates"];

export const statusSignalRouter = {
	list: protectedProcedure
		.route({ method: "GET", path: "/application-updates", tags, summary: "List suggested status changes" })
		.input(z.strictObject({}).optional())
		.output(z.array(statusSignalSchema))
		.handler(({ context }) => statusSignalService.list(context.user.id)),
	read: protectedProcedure
		.route({ method: "POST", path: "/application-updates/read", tags, summary: "Read a pasted message" })
		.input(pastedMessageInputSchema)
		.output(pastedMessageResultSchema)
		.handler(({ context, input }) => statusSignalService.read(context.user.id, input.message)),
	confirm: protectedProcedure
		.route({ method: "POST", path: "/application-updates/confirm", tags, summary: "Confirm or correct a suggestion" })
		.input(confirmSignalInputSchema)
		.output(statusSignalSchema)
		.handler(({ context, input }) => statusSignalService.confirm(context.user.id, input)),
	dismiss: protectedProcedure
		.route({ method: "POST", path: "/application-updates/dismiss", tags, summary: "Dismiss a suggestion" })
		.input(idInputSchema)
		.output(z.void())
		.handler(({ context, input }) => statusSignalService.dismiss(context.user.id, input.id)),
	delete: protectedProcedure
		.route({ method: "DELETE", path: "/application-updates/{id}", tags, summary: "Delete a suggestion" })
		.input(idInputSchema)
		.output(z.void())
		.handler(({ context, input }) => statusSignalService.delete(context.user.id, input.id)),
	deleteAll: protectedProcedure
		.route({ method: "DELETE", path: "/application-updates", tags, summary: "Delete every suggestion" })
		.input(z.strictObject({}).optional())
		.output(z.void())
		.handler(({ context }) => statusSignalService.deleteAll(context.user.id)),
};
