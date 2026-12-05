import z from "zod";
import {
	auditLogInputSchema,
	auditLogSchema,
	banInputSchema,
	bansViewSchema,
	findAccountInputSchema,
	foundAccountSchema,
	operatorChangeInputSchema,
	operatorsViewSchema,
} from "@reactive-resume/schema/operators";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { operatorProcedure } from "../listings/operator";
import { auditLog } from "./audit";
import { banAccount, bansView, liftBan } from "./bans";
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
	/** Banned accounts (D-090): can't sign in or use the API; every ban and lift is recorded. */
	bans: {
		view: operatorProcedure
			.route({
				method: "GET",
				path: "/operators/bans",
				tags,
				operationId: "listBannedAccounts",
				summary: "Banned accounts, and recent bans and lifts (operators only)",
			})
			.input(z.object({}))
			.output(bansViewSchema)
			.handler(() => bansView()),
		ban: operatorProcedure
			.route({
				method: "POST",
				path: "/operators/bans",
				tags,
				operationId: "banAccount",
				summary: "Ban an account (operators only)",
				description:
					"Signs the account out everywhere and refuses its sign-in, API keys and OAuth tokens until the ban ends or is lifted. Operators and your own account can't be banned. The reason is kept for operators only.",
			})
			.use(resumeMutationRateLimit)
			.input(banInputSchema)
			.output(z.object({ ok: z.literal(true) }))
			.handler(({ input, context }) => banAccount(context.user.id, input.userId, input.reason, input.days)),
		lift: operatorProcedure
			.route({
				method: "DELETE",
				path: "/operators/bans/{userId}",
				tags,
				operationId: "liftBan",
				summary: "Lift an account's ban (operators only)",
				description: "The reason is recorded with the change.",
			})
			.use(resumeMutationRateLimit)
			.input(operatorChangeInputSchema)
			.output(z.object({ ok: z.literal(true) }))
			.handler(({ input, context }) => liftBan(context.user.id, input.userId, input.reason)),
	},
	/** The operator audit log (D-091): what operators did, newest first, across every operator record. */
	audit: operatorProcedure
		.route({
			method: "GET",
			path: "/operators/audit",
			tags,
			operationId: "listOperatorAudit",
			summary: "What operators did, newest first (operators only)",
			description:
				"Role changes, bans, source approvals and terms, board actions and sponsor register imports and removals, 50 at a time. Pass the returned cursor for older entries.",
		})
		.input(auditLogInputSchema)
		.output(auditLogSchema)
		.handler(({ input }) => auditLog(input)),
};
