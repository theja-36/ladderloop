/** Loads what compose.ts needs, from the signed-in person's own records only. Nothing here saves or calls a model. */
import type { LetterLength, LetterTone } from "./compose";
import { ORPCError } from "@orpc/client";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { buildMarkdown } from "@reactive-resume/resume/markdown";
import { checkLetter, composeLetter } from "./compose";
import { coverLetterService } from "./service";

async function linkedApplication(userId: string, id: string | null) {
	if (!id) return null;
	const [row] = await db
		.select()
		.from(tables.application)
		.where(and(eq(tables.application.id, id), eq(tables.application.userId, userId)));
	return row ?? null;
}

const activeFacts = (userId: string) =>
	and(eq(tables.careerFact.userId, userId), eq(tables.careerFact.status, "active"));

export const letterAssist = {
	async compose(userId: string, input: { id: string; factIds: string[]; tone: LetterTone; length: LetterLength }) {
		const letter = await coverLetterService.getById({ id: input.id, userId });
		const application = await linkedApplication(userId, letter.sourceApplicationId);
		if (!application) throw new ORPCError("BAD_REQUEST", { message: "Link this letter to an application first." });
		const rows = input.factIds.length
			? await db
					.select({ id: tables.careerFact.id, text: tables.careerFact.text })
					.from(tables.careerFact)
					.where(and(activeFacts(userId), inArray(tables.careerFact.id, input.factIds)))
			: [];
		if (rows.length !== new Set(input.factIds).size) throw new ORPCError("NOT_FOUND");
		const byId = new Map(rows.map((row) => [row.id, row.text]));
		return {
			html: composeLetter({
				role: application.role,
				company: application.company,
				// In the order the person ticked them.
				facts: input.factIds.flatMap((factId) => byId.get(factId) ?? []),
				tone: input.tone,
				length: input.length,
			}),
		};
	},

	async check(userId: string, id: string) {
		const letter = await coverLetterService.getById({ id, userId });
		const application = await linkedApplication(userId, letter.sourceApplicationId);
		const [facts, resumes, others] = await Promise.all([
			db.select({ text: tables.careerFact.text }).from(tables.careerFact).where(activeFacts(userId)),
			letter.sourceResumeId
				? db
						.select({ data: tables.resume.data })
						.from(tables.resume)
						.where(and(eq(tables.resume.id, letter.sourceResumeId), eq(tables.resume.userId, userId)))
				: Promise.resolve([]),
			db
				.select({ company: tables.application.company })
				.from(tables.application)
				.where(
					and(
						eq(tables.application.userId, userId),
						isNull(tables.application.trashedAt),
						application ? ne(tables.application.id, application.id) : undefined,
					),
				)
				.limit(500),
		]);
		return {
			findings: checkLetter({
				html: letter.content,
				company: application?.company ?? (letter.recipientCompany || null),
				sources: [
					...facts.map((fact) => fact.text),
					...resumes.map((resume) => buildMarkdown(resume.data)),
					application?.jobDescription ?? "",
					application?.role ?? "",
				],
				otherCompanies: others.map((row) => row.company),
			}),
		};
	},
};
