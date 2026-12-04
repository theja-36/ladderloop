import z from "zod";
import {
	sponsorLookupInputSchema,
	sponsorLookupResultSchema,
	sponsorRegisterStatusSchema,
} from "@reactive-resume/schema/sponsors";
import { protectedProcedure } from "../../context";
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
};
