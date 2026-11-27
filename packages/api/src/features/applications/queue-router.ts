import z from "zod";
import { applicationPacketSchema } from "@reactive-resume/schema/applications/autofill";
import {
	queueAddResultSchema,
	queueAddSchema,
	queueApproveSchema,
	queueItemInputSchema,
	queueOverviewSchema,
	queuePauseSchema,
} from "@reactive-resume/schema/applications/queue";
import { protectedProcedure } from "../../context";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { packetProcedure } from "./packet-router";
import { applyQueue } from "./queue";

const tags = ["Applications"];

// There is no submit route, on purpose: no destination lol knows has permitted it (D-003, D-008, D-071). Like the
// packet routes, none of these is in the MCP allowlist.
export const queueRouter = {
	overview: protectedProcedure
		.route({ method: "GET", path: "/apply-queue", tags, summary: "List the application queue and its log" })
		.input(z.strictObject({}).optional())
		.output(queueOverviewSchema)
		.handler(({ context }) => applyQueue.overview(context.user.id)),
	add: protectedProcedure
		.route({ method: "POST", path: "/apply-queue", tags, summary: "Add saved applications to the queue" })
		.input(queueAddSchema)
		.use(resumeMutationRateLimit)
		.output(queueAddResultSchema)
		.handler(({ context, input }) => applyQueue.add(context.user.id, input.applicationIds)),
	approve: packetProcedure
		.route({ method: "POST", path: "/apply-queue/approve", tags, summary: "Approve the exact packet reviewed" })
		.input(queueApproveSchema)
		.output(z.void())
		.handler(({ context, input }) => applyQueue.approve(context.user.id, input)),
	take: packetProcedure
		.route({ method: "POST", path: "/apply-queue/take", tags, summary: "Take one approved packet; never submit" })
		.input(queueItemInputSchema)
		.output(applicationPacketSchema)
		.handler(({ context, input }) => {
			context.resHeaders?.set("Cache-Control", "private, no-store");
			return applyQueue.take(context.user.id, input.itemId, context.resHeaders);
		}),
	remove: protectedProcedure
		.route({ method: "POST", path: "/apply-queue/remove", tags, summary: "Remove an application from the queue" })
		.input(queueItemInputSchema)
		.output(z.void())
		.handler(({ context, input }) => applyQueue.remove(context.user.id, input.itemId)),
	pause: protectedProcedure
		.route({ method: "POST", path: "/apply-queue/pause", tags, summary: "Pause or resume the queue" })
		.input(queuePauseSchema)
		.output(z.void())
		.handler(({ context, input }) => applyQueue.setPaused(context.user.id, input.paused)),
};
