/** Saves a word-match requirement check (local-fit.ts) as the application's latest fit item. No model, no network. */
import { ORPCError } from "@orpc/client";
import { checkRequirements, postingRequirements, resumeLines } from "./local-fit";
import { careerService, hasFitEvidence } from "./service";

export async function localFitCheck(userId: string, applicationId: string) {
	const context = await careerService.context({ userId, applicationId });
	const application = context.application;
	if (!application) throw new ORPCError("NOT_FOUND");
	if (!hasFitEvidence(context))
		throw new ORPCError("BAD_REQUEST", {
			message: "Add evidence to Knowledge or explicitly link a resume before checking fit.",
		});
	const listed = application.requirements.map((line) => line.trim()).filter(Boolean);
	const lines = listed.length ? listed : postingRequirements(application.jobDescription ?? "");
	if (!lines.length)
		throw new ORPCError("BAD_REQUEST", { message: "Paste the job description into this application first." });

	const evidence = [
		...context.facts
			// A preference says what someone wants, not what they have done.
			.filter((fact) => fact.category !== "preference")
			.map((fact) => ({ text: fact.text, factId: fact.id })),
		...context.stories.flatMap((story) =>
			[story.data.action, story.data.result].filter(Boolean).map((text) => ({ text })),
		),
		...resumeLines(context.resume?.text ?? "").map((text) => ({ text })),
	];
	const { requirements, unchecked } = checkRequirements(lines, evidence, application);
	const found = requirements.filter((requirement) => requirement.status !== "missing").length;

	return careerService.saveSavedItem({
		userId,
		applicationId,
		interviewId: null,
		title: "Requirements check",
		data: {
			kind: "fit",
			method: "rules",
			headline: `${found} of ${requirements.length} requirements have evidence`,
			summary: "Matched by shared words, without a model. Read each line yourself.",
			requirements,
			unchecked: unchecked.map((line) => line.slice(0, 300)),
			checks: [],
			ask: null,
		},
		evidence: {
			factIds: [...new Set(requirements.flatMap((requirement) => requirement.factIds))],
			storyIds: [],
		},
		inputVersion: context.version,
		expectedMemoryVersion: context.memoryVersion,
		expectedKnowledgeVersion: context.knowledgeVersion,
		expectedPipelineRevision: context.pipelineRevision,
	});
}
