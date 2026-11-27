import { z } from "zod";
import {
	contactFlagSchema,
	idInputSchema,
	outreachApproveSchema,
	outreachContactInputSchema,
	outreachContactUpdateSchema,
	outreachDraftInputSchema,
	outreachDraftSchema,
	outreachDraftUpdateSchema,
	outreachOverviewSchema,
} from "@reactive-resume/schema/workspace";
import { protectedProcedure } from "../../context";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { outreachService } from "./service";

const tags = ["Outreach"];
const write = (method: "POST" | "PUT" | "DELETE", path: `/${string}`, summary: string) =>
	protectedProcedure.route({ method, path, tags, summary });

// There is no send route, on purpose (D-051).
export const outreachRouter = {
	overview: protectedProcedure
		.route({ method: "GET", path: "/outreach", tags, summary: "List contacts and drafts" })
		.input(z.strictObject({}).optional())
		.output(outreachOverviewSchema)
		.handler(({ context }) => outreachService.overview(context.user.id)),
	addContact: write("POST", "/outreach/contacts", "Add a contact")
		.input(outreachContactInputSchema)
		.use(resumeMutationRateLimit)
		.output(z.object({ id: z.string() }))
		.handler(({ context, input }) => outreachService.addContact(context.user.id, input)),
	updateContact: write("PUT", "/outreach/contacts/{id}", "Edit a contact")
		.input(outreachContactUpdateSchema)
		.output(z.void())
		.handler(({ context, input }) => outreachService.updateContact(context.user.id, input)),
	deleteContact: write("DELETE", "/outreach/contacts/{id}", "Delete a contact and its drafts")
		.input(idInputSchema)
		.output(z.void())
		.handler(({ context, input }) => outreachService.deleteContact(context.user.id, input.id)),
	setReplied: write("POST", "/outreach/contacts/replied", "Record that a contact replied")
		.input(contactFlagSchema)
		.output(z.void())
		.handler(({ context, input }) => outreachService.setReplied(context.user.id, input.id, input.value)),
	setSuppressed: write("POST", "/outreach/contacts/suppressed", "Stop or allow writing to a contact")
		.input(contactFlagSchema)
		.output(z.void())
		.handler(({ context, input }) => outreachService.setSuppressed(context.user.id, input.id, input.value)),
	createDraft: write("POST", "/outreach/drafts", "Start a draft from a template")
		.input(outreachDraftInputSchema)
		.use(resumeMutationRateLimit)
		.output(outreachDraftSchema)
		.handler(({ context, input }) => outreachService.createDraft(context.user.id, input)),
	updateDraft: write("PUT", "/outreach/drafts/{id}", "Edit a draft")
		.input(outreachDraftUpdateSchema)
		.output(outreachDraftSchema)
		.handler(({ context, input }) => outreachService.updateDraft(context.user.id, input)),
	approve: write("POST", "/outreach/drafts/approve", "Approve the exact text shown")
		.input(outreachApproveSchema)
		.output(outreachDraftSchema)
		.handler(({ context, input }) => outreachService.approve(context.user.id, input)),
	recordSent: write("POST", "/outreach/drafts/sent", "Record that you sent it yourself")
		.input(idInputSchema)
		.output(outreachDraftSchema)
		.handler(({ context, input }) => outreachService.recordSent(context.user.id, input.id)),
	deleteDraft: write("DELETE", "/outreach/drafts/{id}", "Delete a draft")
		.input(idInputSchema)
		.output(z.void())
		.handler(({ context, input }) => outreachService.deleteDraft(context.user.id, input.id)),
};
