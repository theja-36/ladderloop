import type {
	AutopilotItemState,
	AutopilotSettings,
	AutopilotProposal,
	AutopilotQuestion,
	AutopilotWhy,
} from "@reactive-resume/schema/autopilot";
import type { ListingView } from "@reactive-resume/schema/listings";
import { and, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { tailorForJob } from "@reactive-resume/resume/job-tailor";
import { buildMarkdown } from "@reactive-resume/resume/markdown";
import { QUEUE_LIMITS } from "@reactive-resume/schema/applications/queue";
import { generateId } from "@reactive-resume/utils/string";
import { applicationProfileService } from "../application-profile/service";
import { findTrackedPosting } from "../applications/duplicates";
import { applyQueue } from "../applications/queue";
import { lockUser } from "../documents/ownership";
import { listingService } from "../listings/service";
import { resumeService } from "../resume/service";
import { type AiDrafter } from "./ai-draft";
import { AI_FAILED_NOTE, AI_LIMIT_NOTE, AI_NOTE, NO_AI_NOTE, localDraft, type DraftFact } from "./draft";
import { type SendDeps, sendableLetter, sendItem } from "./send";

export const stateOf = (questions: readonly AutopilotQuestion[]): AutopilotItemState =>
	questions.some((question) => question.blocking && !question.answered) ? "needs-input" : "ready";

/** The person's main resume: the one marked primary, else the most recently edited base resume (not a job copy). */
export async function pickResume(userId: string): Promise<string | null> {
	const [row] = await db
		.select({ id: tables.resume.id })
		.from(tables.resume)
		.where(and(eq(tables.resume.userId, userId), isNull(tables.resume.trashedAt), isNull(tables.resume.applicationId)))
		.orderBy(desc(tables.resume.isPrimary), desc(tables.resume.updatedAt))
		.limit(1);
	return row?.id ?? null;
}

/** Confirmed, switched-on career facts that describe what the person has done. Never preferences or forgotten facts. */
export async function loadFacts(userId: string): Promise<DraftFact[]> {
	const rows = await db
		.select({ id: tables.careerFact.id, text: tables.careerFact.text })
		.from(tables.careerFact)
		.where(
			and(
				eq(tables.careerFact.userId, userId),
				eq(tables.careerFact.status, "active"),
				isNull(tables.careerFact.applicationId),
				sql`${tables.careerFact.category} in ('accomplishment', 'experience', 'skill')`,
			),
		)
		.orderBy(desc(tables.careerFact.updatedAt))
		.limit(200);
	return rows;
}

const MAX_SKILL_QUESTIONS = 5;

/** The skills the person confirmed: their active Knowledge facts in the skill category (D-083). */
export async function loadConfirmedSkills(userId: string): Promise<string[]> {
	const rows = await db
		.select({ text: tables.careerFact.text })
		.from(tables.careerFact)
		.where(
			and(
				eq(tables.careerFact.userId, userId),
				eq(tables.careerFact.status, "active"),
				eq(tables.careerFact.category, "skill"),
			),
		)
		.limit(300);
	return rows.map((row) => row.text.trim()).filter((text) => text.length > 0 && text.length <= 60);
}

const queueFullQuestion = (): AutopilotQuestion => ({
	id: generateId(),
	kind: "queue-full",
	text: `Your apply queue is full (${QUEUE_LIMITS.items} applications). Approve, remove or finish some; this one is queued on the next run.`,
	answered: false,
	blocking: true,
});

export type PrepareInput = {
	userId: string;
	view: ListingView;
	why: AutopilotWhy;
};
export type PrepareDeps = {
	ai: AiDrafter | null;
	/** The person's settings: sending by email is tried only when they turned it on (D-084). */
	settings?: AutopilotSettings;
	send?: SendDeps;
	now: Date;
	signal?: AbortSignal;
	/** Re-checked under the person's lock, so a manual run and a scheduled run cannot pass it together. */
	maxPerDay?: number;
};
export type PrepareResult =
	| { outcome: "skipped" }
	| { outcome: "prepared"; itemId: string; state: AutopilotItemState; sentTo?: string };

const DAY_MS = 86_400_000;

class AlreadyHandled extends Error {}

/**
 * Prepares one application. Creates a `saved` application marked as autopilot's, drafts as proposals, and queues it for
 * review. It never submits, never signs in, never fetches the posting, and never answers a sensitive question.
 */
export async function prepareOne(input: PrepareInput, deps: PrepareDeps): Promise<PrepareResult> {
	const { userId, view, why } = input;
	const resumeId = await pickResume(userId);
	const [facts, resume] = await Promise.all([
		loadFacts(userId),
		resumeId ? resumeService.getById({ id: resumeId, userId }).catch(() => null) : null,
	]);
	// Tailoring from confirmed skills only, and the two scores (D-083, D-084). Nothing is invented: a posting skill the
	// person has not confirmed becomes a yes/no question.
	const confirmedSkills = await loadConfirmedSkills(userId);
	// The design the person chose for applications, if any: only the template changes, never the words.
	const design = deps.settings?.template;
	const base =
		resume && design ? { ...resume.data, metadata: { ...resume.data.metadata, template: design } } : resume?.data;
	const tailoring = base
		? tailorForJob({
				resume: base,
				jobDescription: view.description,
				confirmedSkills,
				company: view.company,
				role: view.title,
				location: view.city ?? undefined,
			})
		: null;
	const draft = localDraft({
		listing: view,
		facts,
		resumeMarkdown: resume ? buildMarkdown(resume.data) : null,
	});
	const questions: AutopilotQuestion[] = [...draft.questions];
	if (!resume)
		questions.unshift({
			id: generateId(),
			kind: "choose-resume",
			text: "Which resume should I use for this application? You have no resume yet: create or import one first.",
			answered: false,
			blocking: true,
		});
	if (!(await applicationProfileService.get(userId)))
		questions.push({
			id: generateId(),
			kind: "application-profile",
			text: "Save and review your private application profile (name and contact details) so the packet can include them.",
			answered: false,
			blocking: false,
		});
	for (const skill of tailoring?.toAsk.slice(0, MAX_SKILL_QUESTIONS) ?? [])
		questions.push({
			id: generateId(),
			kind: "skill-confirm",
			subject: skill,
			text: `This job asks for ${skill}. Do you have it? Yes adds it to your confirmed skills; no leaves it off.`,
			answered: false,
			blocking: false,
		});
	const scores = tailoring
		? {
				match: tailoring.match.after,
				matchBefore: tailoring.match.before,
				format: tailoring.format,
				added: tailoring.added,
				toAsk: tailoring.toAsk.slice(0, MAX_SKILL_QUESTIONS),
			}
		: null;
	const aiReady = deps.ai ? await deps.ai.available(userId) : false;
	const note = aiReady ? null : NO_AI_NOTE;

	let created: { itemId: string; applicationId: string } | null = null;
	try {
		created = await db.transaction(async (tx) => {
			await lockUser(tx, userId);
			if (deps.maxPerDay !== undefined) {
				const [{ used }] = (await tx
					.select({ used: count() })
					.from(tables.autopilotItem)
					.where(
						and(
							eq(tables.autopilotItem.userId, userId),
							gte(tables.autopilotItem.createdAt, new Date(deps.now.getTime() - DAY_MS)),
						),
					)) as [{ used: number }];
				if (used >= deps.maxPerDay) throw new AlreadyHandled();
			}
			const [existing] = await tx
				.select({ id: tables.autopilotItem.id })
				.from(tables.autopilotItem)
				.where(and(eq(tables.autopilotItem.userId, userId), eq(tables.autopilotItem.listingId, view.id)));
			if (existing) throw new AlreadyHandled();
			const [state] = await tx
				.select({ applicationId: tables.jobListingState.applicationId })
				.from(tables.jobListingState)
				.where(and(eq(tables.jobListingState.userId, userId), eq(tables.jobListingState.listingId, view.id)));
			if (state?.applicationId || (await findTrackedPosting(tx, userId, view.listingUrl))) throw new AlreadyHandled();
			const application = await listingService.prepareApplicationIn(tx, userId, view.id, "autopilot");
			if (!application.created) throw new AlreadyHandled();
			await tx
				.update(tables.application)
				.set({ ...(resume ? { resumeId: resume.id } : {}), tags: ["autopilot"] })
				.where(and(eq(tables.application.id, application.applicationId), eq(tables.application.userId, userId)));
			const [item] = await tx
				.insert(tables.autopilotItem)
				.values({
					userId,
					listingId: view.id,
					applicationId: application.applicationId,
					state: stateOf(questions),
					engine: "local",
					why,
					proposals: draft.proposals,
					questions,
					note,
					scores,
					createdAt: deps.now,
				})
				.onConflictDoNothing()
				.returning({ id: tables.autopilotItem.id });
			if (!item) throw new AlreadyHandled();
			return { itemId: item.id, applicationId: application.applicationId };
		});
	} catch (error) {
		if (error instanceof AlreadyHandled) return { outcome: "skipped" };
		throw error;
	}

	// The queue holds it as "ready for review". A queue that is full leaves a question, not a lost item.
	let state = stateOf(questions);
	if (state === "ready") state = await queueIt(userId, created.itemId, created.applicationId, deps.now);

	// Sent by email when the person allowed it and everything passes, with the local letter, before any model rewrite.
	if (deps.settings?.autoSend.enabled && state === "ready") {
		const sent = await sendItem(
			{
				userId,
				itemId: created.itemId,
				applicationId: created.applicationId,
				settings: deps.settings,
				listing: view,
				resume: resume ? { id: resume.id, name: resume.name, data: resume.data } : null,
				tailored: tailoring && (tailoring.added.length > 0 || design) ? tailoring.resume : null,
				scores,
				letter: sendableLetter(draft.proposals),
				blockingQuestions: questions.filter((question) => question.blocking && !question.answered).length,
			},
			{ ...deps.send, now: deps.now },
		);
		if (sent.sent) return { outcome: "prepared", itemId: created.itemId, state, sentTo: sent.to };
	}

	if (deps.ai && aiReady && resume)
		state = (await enrich(userId, created, resume.id, draft.proposals, questions, deps)) ?? state;
	return { outcome: "prepared", itemId: created.itemId, state };
}

/** Puts a prepared application in the apply queue. Returns the item's state afterwards. */
export async function queueIt(
	userId: string,
	itemId: string,
	applicationId: string,
	now: Date,
): Promise<AutopilotItemState> {
	const result = await applyQueue.add(userId, [applicationId], now);
	const refused = result.refused[0]?.reason;
	if (!refused) return "ready";
	const [item] = await db
		.select()
		.from(tables.autopilotItem)
		.where(and(eq(tables.autopilotItem.id, itemId), eq(tables.autopilotItem.userId, userId)));
	if (!item) return "needs-input";
	if (refused === "full") {
		const questions = item.questions.some((question) => question.kind === "queue-full")
			? item.questions
			: [...item.questions, queueFullQuestion()];
		await db
			.update(tables.autopilotItem)
			.set({ state: "needs-input", questions })
			.where(and(eq(tables.autopilotItem.id, itemId), eq(tables.autopilotItem.userId, userId)));
		return "needs-input";
	}
	if (refused === "queued") {
		// Already in the queue under this application: it waits there for review.
		const [own] = await db
			.select({ id: tables.applyQueueItem.id })
			.from(tables.applyQueueItem)
			.where(
				and(
					eq(tables.applyQueueItem.userId, userId),
					eq(tables.applyQueueItem.applicationId, applicationId),
					isNull(tables.applyQueueItem.removedAt),
				),
			);
		if (own) return "ready";
	}
	// The same posting is already applied to, or queued under another application at the same address: nothing to
	// prepare.
	await db
		.update(tables.autopilotItem)
		.set({ state: "dismissed", dismissedAt: now, dismissReason: `queue:${refused}` })
		.where(and(eq(tables.autopilotItem.id, itemId), eq(tables.autopilotItem.userId, userId)));
	return "dismissed";
}

/**
 * Model drafts, when the person has a provider. They replace the local drafts only when they arrive; any failure
 * keeps the local drafts and says so in the item's note. Returns the new state, or null when nothing changed.
 */
async function enrich(
	userId: string,
	created: { itemId: string; applicationId: string },
	resumeId: string,
	local: AutopilotProposal[],
	questions: AutopilotQuestion[],
	deps: PrepareDeps,
): Promise<AutopilotItemState | null> {
	if (!deps.ai) return null;
	const signal = AbortSignal.any([AbortSignal.timeout(240_000), ...(deps.signal ? [deps.signal] : [])]);
	const ai = await deps.ai.draft({ userId, applicationId: created.applicationId, resumeId, signal });
	let proposals = local;
	let remaining = questions;
	// A model letter that still holds a [placeholder] could never be accepted: the local draft, whose blanks the person
	// can fill, is kept instead.
	const aiLetterUsable = ai.letter ? !/\[[^\]]{8,}\]/.test(ai.letter.text) : false;
	if (ai.letter && aiLetterUsable) {
		const html = ai.letter.text
			.split(/\n{2,}/)
			.map(
				(paragraph) => `<p>${paragraph.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</p>`,
			)
			.join("");
		proposals = proposals.map((proposal) =>
			proposal.kind === "cover-letter" && proposal.status === "pending"
				? { ...proposal, body: ai.letter?.text ?? proposal.body, html, origin: "ai" as const, factIds: [] }
				: proposal,
		);
		// The model's letter has no blanks to fill.
		remaining = remaining.filter(
			(question) => question.kind !== "letter-reason" && question.kind !== "letter-experience",
		);
	}
	if (ai.tailoring)
		proposals = [
			...proposals.filter((proposal) => proposal.kind !== "resume-tailoring"),
			{
				id: generateId(),
				kind: "resume-tailoring",
				status: "pending",
				title: "Resume: edits proposed for this job",
				body: "Your AI provider proposed edits in a tailored copy of your resume. Every edit is pending: open the copy to accept or reject each one. Your original resume is unchanged.",
				html: null,
				factIds: [],
				origin: "ai",
				resumeId: ai.tailoring.resumeId,
				threadId: ai.tailoring.threadId,
			},
		];
	const used = Boolean((ai.letter && aiLetterUsable) || ai.tailoring);
	const note = used ? AI_NOTE : ai.limitReached ? AI_LIMIT_NOTE : AI_FAILED_NOTE;
	await db
		.update(tables.autopilotItem)
		.set({ proposals, questions: remaining, engine: used ? "ai" : "local", note })
		.where(and(eq(tables.autopilotItem.id, created.itemId), eq(tables.autopilotItem.userId, userId)));
	return null;
}
