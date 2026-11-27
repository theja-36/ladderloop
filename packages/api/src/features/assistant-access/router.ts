import { ORPCError } from "@orpc/server";
import z from "zod";
import { assistantAccessSchema, assistantPolicySchema } from "@reactive-resume/schema/assistant-access";
import { protectedProcedure } from "../../context";
import { assistantAccess } from "./service";

const tags = ["Assistant access"];

/** An assistant must never widen its own limits, so changes are accepted only from the signed-in browser. */
function fromBrowser(method: string | undefined) {
	if (method !== "session")
		throw new ORPCError("FORBIDDEN", { message: "Change assistant access from Settings in a web browser." });
}

// None of these is in the MCP allowlist.
export const assistantAccessRouter = {
	get: protectedProcedure
		.route({ method: "GET", path: "/assistant-access", tags, summary: "Read assistant limits and recent calls" })
		.input(z.strictObject({}).optional())
		.output(assistantAccessSchema)
		.handler(async ({ context }) => ({
			policy: await assistantAccess.policy(context.user.id),
			activity: await assistantAccess.activity(context.user.id),
		})),
	save: protectedProcedure
		.route({
			method: "PUT",
			path: "/assistant-access",
			tags,
			summary: "Set what connected assistants may do",
			description: "Requires a browser session; keys and OAuth tokens cannot change their own limits.",
			spec: (operation) => ({ ...operation, security: [{ cookieAuth: [] }] }),
		})
		.input(assistantPolicySchema)
		.output(z.void())
		.handler(({ context, input }) => {
			fromBrowser(context.authentication?.method);
			return assistantAccess.save(context.user.id, input);
		}),
	clearActivity: protectedProcedure
		.route({
			method: "DELETE",
			path: "/assistant-access/activity",
			tags,
			operationId: "deleteAssistantActivity",
			summary: "Clear the assistant activity log",
			description: "Requires a browser session.",
			spec: (operation) => ({ ...operation, security: [{ cookieAuth: [] }] }),
		})
		.input(z.strictObject({}).optional())
		.output(z.void())
		.handler(({ context }) => {
			fromBrowser(context.authentication?.method);
			return assistantAccess.clear(context.user.id);
		}),
};
