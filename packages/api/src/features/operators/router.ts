import z from "zod";
import {
	findAccountInputSchema,
	foundAccountSchema,
	operatorChangeInputSchema,
	operatorsViewSchema,
} from "@reactive-resume/schema/operators";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { operatorProcedure } from "../listings/operator";
import { findAccount, grantOperator, operatorsView, revokeOperator } from "./service";

const tags = ["Operators"];

/** Operators only (D-089). Every change is recorded with who made it and why. */
export const operatorsRouter = {
	view: operatorProcedure
		.route({
			method: "GET",
			path: "/operators",
			tags,
			operationId: "listOperators",
			summary: "Who is an operator, and recent changes (operators only)",
		})
		.input(z.object({}))
		.output(operatorsViewSchema)
		.handler(({ context }) => operatorsView(context.user.id)),
	find: operatorProcedure
		.route({
			method: "POST",
			path: "/operators/find",
			tags,
			operationId: "findOperatorCandidate",
			summary: "Find one account by its exact email or username (operators only)",
			description: "Exact matches only; nothing is listed or searched by part of a name. The email is shown masked.",
		})
		.use(resumeMutationRateLimit)
		.input(findAccountInputSchema)
		.output(foundAccountSchema)
		.handler(({ input }) => findAccount(input.query)),
	grant: operatorProcedure
		.route({
			method: "POST",
			path: "/operators",
			tags,
			operationId: "grantOperator",
			summary: "Make an account an operator (operators only)",
			description: "Only a verified, unbanned account. The reason is recorded with the change.",
		})
		.use(resumeMutationRateLimit)
		.input(operatorChangeInputSchema)
		.output(z.object({ ok: z.literal(true) }))
		.handler(({ input, context }) => grantOperator(context.user.id, input.userId, input.reason)),
	revoke: operatorProcedure
		.route({
			method: "DELETE",
			path: "/operators/{userId}",
			tags,
			operationId: "revokeOperator",
			summary: "Remove an account's operator role (operators only)",
			description: "Refused for the last operator. The reason is recorded with the change.",
		})
		.use(resumeMutationRateLimit)
		.input(operatorChangeInputSchema)
		.output(z.object({ ok: z.literal(true) }))
		.handler(({ input, context }) => revokeOperator(context.user.id, input.userId, input.reason)),
};
