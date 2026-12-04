import { ORPCError } from "@orpc/client";
import z from "zod";
import { protectedProcedure } from "../../context";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { disconnect, mailStatus, startConnection } from "./connection";

const tags = ["Mail"];

const statusSchema = z.object({
	available: z.boolean(),
	connected: z.boolean(),
	address: z.string().nullable(),
	canSend: z.boolean(),
	broken: z.boolean(),
	connectedAt: z.string().nullable(),
});

/** Paths inside the app only, so the callback can never send the browser to another site. */
const returnToSchema = z
	.string()
	.max(200)
	.regex(/^\/(?!\/)[\w\-/?=&.]*$/, "A path inside the app.")
	.default("/dashboard/autopilot");

export const mailRouter = {
	status: protectedProcedure
		.route({
			method: "GET",
			path: "/mail/status",
			tags,
			operationId: "getMailStatus",
			summary: "Whether Gmail is connected for sending and reply alerts",
		})
		.input(z.object({}).optional())
		.output(statusSchema)
		.handler(({ context }) => mailStatus(context.user.id)),

	connect: protectedProcedure
		.route({
			method: "POST",
			path: "/mail/connect",
			tags,
			operationId: "connectMail",
			summary: "Start connecting Gmail",
			description: "Signed-in session only. Returns Google's consent address; the browser goes there and comes back.",
		})
		.use(resumeMutationRateLimit)
		.input(z.object({ returnTo: returnToSchema }))
		.output(z.object({ url: z.string() }))
		.handler(({ context, input }) => {
			if (context.authentication?.method !== "session")
				throw new ORPCError("FORBIDDEN", { message: "Connect Gmail from the web app, signed in." });
			return startConnection(context.user.id, input.returnTo);
		}),

	disconnect: protectedProcedure
		.route({
			method: "POST",
			path: "/mail/disconnect",
			tags,
			operationId: "disconnectMail",
			summary: "Disconnect Gmail",
			description: "Any credential may disconnect. Sending and follow-ups stop at once.",
		})
		.input(z.object({}).optional())
		.output(statusSchema)
		.handler(({ context }) => disconnect(context.user.id)),
};
