import { z } from "zod";
import {
	employerDetailSchema,
	employerFilterSchema,
	employerFollowInputSchema,
	employerKeySchema,
	employerListSchema,
	employerNoteInputSchema,
} from "@reactive-resume/schema/workspace";
import { protectedProcedure } from "../../context";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { employerService } from "./service";

const tags = ["Employers"];

export const employerRouter = {
	list: protectedProcedure
		.route({ method: "POST", path: "/employers/search", tags, summary: "List employers with listings or notes" })
		.input(employerFilterSchema)
		.output(employerListSchema)
		.handler(({ context, input }) => employerService.list(context.user.id, input)),
	detail: protectedProcedure
		.route({ method: "POST", path: "/employers/detail", tags, summary: "Read one employer" })
		.input(z.strictObject({ key: employerKeySchema }))
		.output(employerDetailSchema)
		.handler(({ context, input }) => employerService.detail(context.user.id, input.key)),
	saveNote: protectedProcedure
		.route({ method: "PUT", path: "/employers/note", tags, summary: "Save your private note" })
		.input(employerNoteInputSchema)
		.use(resumeMutationRateLimit)
		.output(z.void())
		.handler(({ context, input }) => employerService.saveNote(context.user.id, input)),
	setFollowing: protectedProcedure
		.route({ method: "PUT", path: "/employers/follow", tags, summary: "Follow or unfollow an employer" })
		.input(employerFollowInputSchema)
		.use(resumeMutationRateLimit)
		.output(z.void())
		.handler(({ context, input }) => employerService.setFollowing(context.user.id, input.key, input.following)),
};
