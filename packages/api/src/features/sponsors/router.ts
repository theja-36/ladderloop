import z from "zod";
import {
	sponsorLookupInputSchema,
	sponsorLookupResultSchema,
	sponsorRegisterAdminSchema,
	sponsorRegisterImportInputSchema,
	sponsorRegisterImportReportSchema,
	sponsorRegisterStatusSchema,
} from "@reactive-resume/schema/sponsors";
import { protectedProcedure } from "../../context";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { operatorProcedure } from "../listings/operator";
import { recordOperatorAction } from "../operators/audit";
import { importRegisterFile, removeRegister, sponsorRegisterAdmin } from "./admin";
import { lookupSponsor, registerStatus } from "./lookup";

const tags = ["Sponsors"];

export const sponsorsRouter = {
	lookup: protectedProcedure
		.route({
			method: "POST",
			path: "/sponsors/lookup",
			tags,
			operationId: "lookupSponsor",
			summary: "Look up an employer on a sponsor register",
			description:
				"Compares a company name with the imported register for a country (the UK register of licensed sponsors for GB). Names are matched exactly after normalising case, punctuation and legal forms, then by the same words in another order; one organisation is never mapped to a different one. A listed employer is not a promise to sponsor a role, and an absent one is not a refusal.",
		})
		.input(sponsorLookupInputSchema)
		.output(sponsorLookupResultSchema)
		.handler(({ input }) => lookupSponsor(input.company, input.country)),

	registers: protectedProcedure
		.route({
			method: "GET",
			path: "/sponsors/registers",
			tags,
			operationId: "listSponsorRegisters",
			summary: "Which sponsor registers are imported, and how current they are",
		})
		.input(z.object({}).optional())
		.output(sponsorRegisterStatusSchema)
		.handler(() => registerStatus()),

	admin: {
		view: operatorProcedure
			.route({
				method: "GET",
				path: "/sponsors/admin",
				tags,
				operationId: "getSponsorRegisterAdmin",
				summary: "Every sponsor register LadderLoop can import, what each holds, and recent imports (operators only)",
			})
			.input(z.object({}))
			.output(sponsorRegisterAdminSchema)
			.handler(() => sponsorRegisterAdmin()),
		import: operatorProcedure
			.route({
				method: "POST",
				path: "/sponsors/admin/imports",
				tags,
				operationId: "importSponsorRegisterFile",
				summary: "Check or import a downloaded sponsor register file (operators only)",
				description:
					"Upload the file as published (CSV, the Irish .xlsx, or the Dutch page saved as .html). With dryRun it is read and checked and nothing changes; otherwise it replaces that country's register in one transaction. LadderLoop fetches nothing.",
			})
			.use(resumeMutationRateLimit)
			.input(sponsorRegisterImportInputSchema)
			.output(sponsorRegisterImportReportSchema)
			.handler(({ input, context }) => importRegisterFile(context.user.id, input)),
		remove: operatorProcedure
			.route({
				method: "DELETE",
				path: "/sponsors/admin/registers/{market}",
				tags,
				operationId: "removeSponsorRegister",
				summary: "Remove a country's sponsor register (operators only)",
				description: "Employer checks against it stop at once. The import history stays.",
			})
			.use(resumeMutationRateLimit)
			.input(z.object({ market: z.string().regex(/^[A-Z]{2}$/) }))
			.output(z.object({ removed: z.number().int() }))
			.handler(async ({ input, context }) => {
				const result = await removeRegister(input.market);
				await recordOperatorAction(context.user.id, "register.remove", input.market, result.removed);
				return result;
			}),
	},
};
