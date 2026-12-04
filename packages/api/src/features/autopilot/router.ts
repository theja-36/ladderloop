import { ORPCError } from "@orpc/client";
import z from "zod";
import {
	autopilotAnswerInputSchema,
	autopilotCountsSchema,
	autopilotDismissInputSchema,
	autopilotInboxInputSchema,
	autopilotItemSchema,
	autopilotProposalDecisionSchema,
	autopilotReviewNextSchema,
	autopilotRunResultSchema,
	autopilotSettingsInputSchema,
	autopilotSettingsSchema,
} from "@reactive-resume/schema/autopilot";
import { protectedProcedure } from "../../context";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { isMailConnected } from "../mail/connection";
import { autopilotInbox } from "./inbox";
import { runNow } from "./run";
import { getSettings, setPaused, updateSettings, widensSending } from "./settings";

const tags = ["Autopilot"];
const idInput = z.strictObject({ id: z.string().min(1).max(64) });

/**
 * Autopilot prepares applications for review (D-077, D-082). There is no route that submits, no route that approves
 * more than one packet, and nothing here is in the MCP allowlist. Approving stays `applyQueue.approve`: one packet, bound
 * to its exact payload hash.
 */
export const autopilotRouter = {
	settings: {
		get: protectedProcedure
			.route({
				method: "GET",
				path: "/autopilot/settings",
				tags,
				operationId: "getAutopilotSettings",
				summary: "Your autopilot settings",
				description: "Off until you turn it on. Defaults are returned when nothing has been saved.",
			})
			.input(z.object({}).optional())
			.output(autopilotSettingsSchema)
			.handler(({ context }) => getSettings(context.user.id)),
		update: protectedProcedure
			.route({
				method: "PATCH",
				path: "/autopilot/settings",
				tags,
				operationId: "updateAutopilotSettings",
				summary: "Change autopilot settings",
				description:
					"Turning autopilot on is limited to a signed-in session, not an API key or assistant. Turning it on starts from now: listings seen earlier are never prepared.",
			})
			.use(resumeMutationRateLimit)
			.input(autopilotSettingsInputSchema)
			.output(autopilotSettingsSchema)
			.handler(async ({ context, input }) => {
				if (context.authentication?.method !== "session" && widensSending(input, await getSettings(context.user.id)))
					throw new ORPCError("FORBIDDEN", {
						message: "Turn this on from the web app, signed in: it lets autopilot act for you.",
					});
				return updateSettings(context.user.id, input, { mailConnected: await isMailConnected(context.user.id) });
			}),
	},

	pause: protectedProcedure
		.route({
			method: "POST",
			path: "/autopilot/pause",
			tags,
			operationId: "pauseAutopilot",
			summary: "Kill switch: stop autopilot now",
			description: "Nothing is prepared or notified until you resume. A run already going stops before its next item.",
		})
		.input(z.object({}).optional())
		.output(autopilotSettingsSchema)
		.handler(({ context }) => setPaused(context.user.id, true)),

	resume: protectedProcedure
		.route({
			method: "POST",
			path: "/autopilot/resume",
			tags,
			operationId: "resumeAutopilot",
			summary: "Switch autopilot back on after a pause",
		})
		.use(resumeMutationRateLimit)
		.input(z.object({}).optional())
		.output(autopilotSettingsSchema)
		.handler(({ context }) => {
			// The kill switch is undone only by the person, signed in, as switching on is (D-082).
			if (context.authentication?.method !== "session")
				throw new ORPCError("FORBIDDEN", { message: "Resume autopilot from the app, signed in." });
			return setPaused(context.user.id, false);
		}),

	counts: protectedProcedure
		.route({
			method: "GET",
			path: "/autopilot/counts",
			tags,
			operationId: "getAutopilotCounts",
			summary: "Numbers for the Today screen",
		})
		.input(z.object({}).optional())
		.output(autopilotCountsSchema)
		.handler(({ context }) => autopilotInbox.counts(context.user.id)),

	inbox: protectedProcedure
		.route({
			method: "GET",
			path: "/autopilot/inbox",
			tags,
			operationId: "listAutopilotInbox",
			summary: "Applications autopilot prepared",
			description:
				"Ready (waiting for your approval), needs-input (with the exact question) or dismissed. Newest first. Each item says why it was prepared.",
		})
		.input(autopilotInboxInputSchema)
		.output(z.array(autopilotItemSchema))
		.handler(({ context, input }) => autopilotInbox.list(context.user.id, input)),

	sent: protectedProcedure
		.route({
			method: "GET",
			path: "/autopilot/sent",
			tags,
			operationId: "listAutopilotSent",
			summary: "Applications autopilot sent by email",
			description:
				"Only applications to employers that asked for them by email, sent from your Gmail under your consent. Each shows where it went, any follow-up and whether the employer replied.",
		})
		.input(z.object({ limit: z.number().int().min(1).max(100).default(50) }).optional())
		.output(z.array(autopilotItemSchema))
		.handler(({ context, input }) => autopilotInbox.sent(context.user.id, input?.limit ?? 50)),

	item: protectedProcedure
		.route({
			method: "GET",
			path: "/autopilot/items/{id}",
			tags,
			operationId: "getAutopilotItem",
			summary: "One prepared item",
		})
		.input(idInput)
		.output(autopilotItemSchema)
		.handler(({ context, input }) => autopilotInbox.get(context.user.id, input.id)),

	reviewNext: protectedProcedure
		.route({
			method: "GET",
			path: "/autopilot/review-next",
			tags,
			operationId: "getNextAutopilotReview",
			summary: "The next item that needs your decision",
			description:
				"Read only. There is no approve-all: you approve one packet at a time, bound to the exact payload you reviewed, with the apply queue's approve route.",
		})
		.input(z.object({}).optional())
		.output(autopilotReviewNextSchema)
		.handler(({ context }) => autopilotInbox.reviewNext(context.user.id)),

	dismiss: protectedProcedure
		.route({
			method: "POST",
			path: "/autopilot/items/{id}/dismiss",
			tags,
			operationId: "dismissAutopilotItem",
			summary: "Reject a prepared application with one tap",
			description:
				"Stores your reason and teaches the next run. exclude employer stops preparing for that employer; exclude kind stops preparing that kind of role.",
		})
		.use(resumeMutationRateLimit)
		.input(autopilotDismissInputSchema)
		.output(z.object({ id: z.string() }))
		.handler(({ context, input }) => autopilotInbox.dismiss(context.user.id, input)),

	decideProposal: protectedProcedure
		.route({
			method: "POST",
			path: "/autopilot/items/{id}/proposals/{proposalId}",
			tags,
			operationId: "decideAutopilotProposal",
			summary: "Accept or reject one draft",
			description:
				"One draft at a time. Accepting a cover letter writes it as a letter linked to the application; a letter with a blank you have not filled cannot be accepted. Nothing is sent to an employer.",
		})
		.use(resumeMutationRateLimit)
		.input(autopilotProposalDecisionSchema)
		.output(autopilotItemSchema)
		.handler(({ context, input }) => autopilotInbox.decide(context.user.id, input)),

	answer: protectedProcedure
		.route({
			method: "POST",
			path: "/autopilot/items/{id}/answers",
			tags,
			operationId: "answerAutopilotQuestion",
			summary: "Answer a question autopilot could not answer for you",
			description:
				"letter-reason and letter-experience fill a blank in the draft letter with your own words; choose-resume takes one of your resume IDs. Visa, authorisation and demographic questions are never asked here: you answer those on the employer's own form.",
		})
		.use(resumeMutationRateLimit)
		.input(autopilotAnswerInputSchema)
		.output(autopilotItemSchema)
		.handler(({ context, input }) => autopilotInbox.answer(context.user.id, input)),

	runNow: protectedProcedure
		.route({
			method: "POST",
			path: "/autopilot/run",
			tags,
			operationId: "runAutopilotNow",
			summary: "Look for new matches and prepare applications now",
			description: "At most once every ten minutes. Prepares only; nothing is submitted.",
		})
		.use(resumeMutationRateLimit)
		.input(z.object({}).optional())
		.output(autopilotRunResultSchema)
		.handler(({ context }) => runNow(context.user.id)),
};
