import { ORPCError } from "@orpc/client";
import { protectedProcedure } from "../../context";
import { listingService } from "./service";

/** Operators are accounts with the `admin` role, signed in with a session (not an API key or OAuth grant). */
export const isOperator = (context: { user: { id: string }; authentication?: { method?: string } | null }) =>
	context.authentication?.method === "session" ? listingService.isOperator(context.user.id) : Promise.resolve(false);

/** Shared operator-only procedures: job sources, boards and sponsor registers. */
export const operatorProcedure = protectedProcedure.use(async ({ context, next }) => {
	if (!(await isOperator(context))) throw new ORPCError("FORBIDDEN", { message: "Only an operator can do this." });
	return next();
});
