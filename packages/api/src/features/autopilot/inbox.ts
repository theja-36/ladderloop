import type {
	AutopilotCounts,
	AutopilotItem,
	AutopilotItemState,
	AutopilotProposal,
} from "@reactive-resume/schema/autopilot";
import { createHash } from "node:crypto";
import { ORPCError } from "@orpc/client";
import { and, asc, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import {
	autopilotAnswerInputSchema,
	autopilotDismissInputSchema,
	autopilotProposalDecisionSchema,
	AUTOPILOT_NEVER,
	isAskingInput,
	isAwaitingReview,
} from "@reactive-resume/schema/autopilot";
import { normalizeOrganisationName } from "@reactive-resume/utils/sponsor-name";
import { applyQueue } from "../applications/queue";
import { coverLetterService } from "../cover-letters/service";
import { lockUser } from "../documents/ownership";
import { EXPERIENCE_BLANK, fillBlank, hasBlank, REASON_BLANK } from "./draft";
import { queueIt, stateOf } from "./prepare";
import { kindOf } from "./rules";
import { excludeEmployer, readSettingsRow, toSettings } from "./settings";

type Row = typeof tables.autopilotItem.$inferSelect;
const MAX_LIST = 200;

type Joined = {
	item: Row;
	listing: {
		id: string;
		title: string;
		company: string;
		city: string | null;
		country: string | null;
		listingUrl: string;
	};
	applicationStatus: string | null;
	queue: { id: string; approvedAt: Date | null; takenAt: Date | null } | null;
	send?: { toAddress: string; sentAt: Date; followUpAt: Date | null; replyAt: Date | null } | null;
};

/** Items with their listing, their application's stage and their apply-queue row, all read through the owner. */
async function read(
	userId: string,
	where: ReturnType<typeof and>,
	limit: number,
	order: "asc" | "desc",
): Promise<Joined[]> {
	const rows = await db
		.select({
			item: tables.autopilotItem,
			listing: {
				id: tables.jobListing.id,
				title: tables.jobListing.title,
				company: tables.jobListing.company,
				city: tables.jobListing.city,
				country: tables.jobListing.country,
				listingUrl: tables.jobListing.listingUrl,
			},
			applicationStatus: tables.application.status,
		})
		.from(tables.autopilotItem)
		.innerJoin(tables.jobListing, eq(tables.jobListing.id, tables.autopilotItem.listingId))
		.leftJoin(
			tables.application,
			and(eq(tables.application.id, tables.autopilotItem.applicationId), eq(tables.application.userId, userId)),
		)
		.where(and(eq(tables.autopilotItem.userId, userId), where))
		.orderBy(order === "asc" ? asc(tables.autopilotItem.createdAt) : desc(tables.autopilotItem.createdAt))
		.limit(limit);
	const applicationIds = rows.flatMap((row) => (row.item.applicationId ? [row.item.applicationId] : []));
	const queued = applicationIds.length
		? await db
				.select({
					id: tables.applyQueueItem.id,
					applicationId: tables.applyQueueItem.applicationId,
					approvedAt: tables.applyQueueItem.approvedAt,
					takenAt: tables.applyQueueItem.takenAt,
				})
				.from(tables.applyQueueItem)
				.where(
					and(
						eq(tables.applyQueueItem.userId, userId),
						isNull(tables.applyQueueItem.removedAt),
						inArray(tables.applyQueueItem.applicationId, applicationIds),
					),
				)
		: [];
	const byApplication = new Map(queued.map((entry) => [entry.applicationId, entry]));
	const itemIds = rows.map((row) => row.item.id);
	const sends = itemIds.length
		? await db
				.select({
					itemId: tables.autopilotSend.itemId,
					toAddress: tables.autopilotSend.toAddress,
					sentAt: tables.autopilotSend.sentAt,
					followUpAt: tables.autopilotSend.followUpAt,
					replyAt: tables.autopilotSend.replyAt,
				})
				.from(tables.autopilotSend)
				.where(and(eq(tables.autopilotSend.userId, userId), inArray(tables.autopilotSend.itemId, itemIds)))
		: [];
	const byItem = new Map(sends.map((entry) => [entry.itemId, entry]));
	return rows.map((row) => ({
		...row,
		send: byItem.get(row.item.id) ?? null,
		queue: row.item.applicationId ? (byApplication.get(row.item.applicationId) ?? null) : null,
	}));
}

function toItem({ item, listing, applicationStatus, queue, send }: Joined): AutopilotItem {
	const queueState: AutopilotItem["queueState"] = !queue
		? applicationStatus && applicationStatus !== "saved"
			? "recorded"
			: null
		: applicationStatus && applicationStatus !== "saved"
			? "recorded"
			: queue.takenAt
				? "taken"
				: queue.approvedAt
					? "approved"
					: "needs-review";
	return {
		id: item.id,
		state: item.state as AutopilotItemState,
		queueState,
		queueItemId: queue?.id ?? null,
		applicationId: item.applicationId,
		listing: {
			id: listing.id,
			title: listing.title,
			company: listing.company,
			place: [listing.city, listing.country].filter(Boolean).join(", ") || null,
			listingUrl: listing.listingUrl,
		},
		why: item.why,
		proposals: item.proposals,
		questions: item.questions,
		engine: item.engine as "local" | "ai",
		note: item.note,
		never: [...AUTOPILOT_NEVER],
		dismissReason: item.dismissReason,
		preparedAt: item.createdAt.toISOString(),
		scores: item.scores ?? null,
		sent: send
			? {
					to: send.toAddress,
					at: send.sentAt.toISOString(),
					followUpAt: send.followUpAt?.toISOString() ?? null,
					replyAt: send.replyAt?.toISOString() ?? null,
				}
			: null,
		notSentBecause: item.notSentBecause,
	};
}

export const autopilotInbox = {
	async list(userId: string, input: { state?: AutopilotItemState | undefined; limit: number }) {
		const rows = await read(
			userId,
			input.state
				? eq(tables.autopilotItem.state, input.state)
				: inArray(tables.autopilotItem.state, ["ready", "needs-input"]),
			input.limit,
			"desc",
		);
		const items = rows.map(toItem);
		// The default view is what still needs the person; finished packets are on the queue and in Applications.
		return input.state ? items : items.filter((item) => isAwaitingReview(item) || isAskingInput(item));
	},

	/** Applications autopilot sent by email, newest first, with their follow-up and reply (D-084 to D-086). */
	async sent(userId: string, limit: number) {
		const sentItems = db
			.select({ id: tables.autopilotSend.itemId })
			.from(tables.autopilotSend)
			.where(eq(tables.autopilotSend.userId, userId));
		const rows = await read(userId, inArray(tables.autopilotItem.id, sentItems), limit, "desc");
		return rows.map(toItem);
	},

	async get(userId: string, id: string): Promise<AutopilotItem> {
		const [row] = await read(userId, eq(tables.autopilotItem.id, id), 1, "desc");
		if (!row) throw new ORPCError("NOT_FOUND");
		return toItem(row);
	},

	/** Counts for the Today screen. `ready` is what waits for a decision: prepared and not yet approved. */
	async counts(userId: string, now = new Date()): Promise<AutopilotCounts> {
		const settings = toSettings(await readSettingsRow(userId));
		const rows = (
			await read(userId, inArray(tables.autopilotItem.state, ["ready", "needs-input"]), MAX_LIST, "desc")
		).map(toItem);
		const [{ createdToday }] = [
			{
				createdToday: (
					await db
						.select({ id: tables.autopilotItem.id })
						.from(tables.autopilotItem)
						.where(
							and(
								eq(tables.autopilotItem.userId, userId),
								gte(tables.autopilotItem.createdAt, new Date(now.getTime() - 86_400_000)),
							),
						)
				).length,
			},
		];
		return {
			enabled: settings.enabled,
			paused: settings.paused,
			ready: rows.filter(isAwaitingReview).length,
			needsInput: rows.filter(isAskingInput).length,
			proposalsPending: rows.reduce(
				(total, item) => total + item.proposals.filter((proposal) => proposal.status === "pending").length,
				0,
			),
			preparedToday: createdToday,
			maxPerDay: settings.maxPerDay,
			remainingToday: Math.max(0, settings.maxPerDay - createdToday),
			lastRunAt: settings.lastRunAt,
		};
	},

	/**
	 * The next item that needs the person: prepared and waiting for approval, oldest first, then ones waiting for an
	 * answer. It only reads. Approving is `applyQueue.approve`, one packet at a time, bound to the exact payload (D-082).
	 */
	async reviewNext(userId: string) {
		const rows = (
			await read(userId, inArray(tables.autopilotItem.state, ["ready", "needs-input"]), MAX_LIST, "asc")
		).map(toItem);
		const waiting = rows.filter(isAwaitingReview);
		const asking = rows.filter(isAskingInput);
		const next = waiting[0] ?? asking[0] ?? null;
		return { item: next, remaining: waiting.length + asking.length };
	},

	/**
	 * Rejects an item with one tap. The reason is kept and teaches the next run: the listing is set aside in Discover,
	 * and, when asked, the employer or the kind of role is excluded. The prepared application is moved to Trash (it can
	 * be restored) if the person has not touched it, and leaves the apply queue.
	 */
	async dismiss(userId: string, rawInput: unknown) {
		const input = autopilotDismissInputSchema.parse(rawInput);
		const now = new Date();
		return await db
			.transaction(async (tx) => {
				await lockUser(tx, userId);
				const [row] = await tx
					.select({
						item: tables.autopilotItem,
						company: tables.jobListing.company,
						kind: tables.jobListing.kind,
						employmentType: tables.jobListing.employmentType,
					})
					.from(tables.autopilotItem)
					.innerJoin(tables.jobListing, eq(tables.jobListing.id, tables.autopilotItem.listingId))
					.where(and(eq(tables.autopilotItem.id, input.id), eq(tables.autopilotItem.userId, userId)))
					.for("update", { of: tables.autopilotItem });
				if (!row) throw new ORPCError("NOT_FOUND");
				if (row.item.state === "dismissed") return { id: row.item.id };
				if (input.exclude === "kind") {
					const kind = kindOf({
						kind: row.kind === "internship" ? "internship" : "job",
						employmentType: row.employmentType as never,
					});
					if (!kind)
						throw new ORPCError("BAD_REQUEST", { message: "This listing does not say what type of role it is." });
					await tx.insert(tables.autopilotSettings).values({ userId }).onConflictDoNothing();
					const [settings] = await tx
						.select()
						.from(tables.autopilotSettings)
						.where(eq(tables.autopilotSettings.userId, userId))
						.for("update");
					const kinds = (settings?.kinds ?? []).filter((entry) => entry !== kind);
					if (kinds.length === 0)
						throw new ORPCError("BAD_REQUEST", {
							message: "That is the only kind of role left. Turn autopilot off instead.",
						});
					await tx.update(tables.autopilotSettings).set({ kinds }).where(eq(tables.autopilotSettings.userId, userId));
				}
				if (input.exclude === "employer")
					await excludeEmployer(tx, userId, { norm: normalizeOrganisationName(row.company), label: row.company });
				await tx
					.update(tables.autopilotItem)
					.set({ state: "dismissed", dismissedAt: now, dismissReason: input.reason })
					.where(eq(tables.autopilotItem.id, row.item.id));
				await tx
					.insert(tables.jobListingState)
					.values({ userId, listingId: row.item.listingId, state: "dismissed", reason: input.reason })
					.onConflictDoUpdate({
						target: [tables.jobListingState.userId, tables.jobListingState.listingId],
						set: { state: "dismissed", reason: input.reason, changedAt: now },
					});
				return { id: row.item.id, applicationId: row.item.applicationId };
			})
			.then(async (result) => {
				// Outside the transaction: the queue and the application have their own owners and locks.
				if (!("applicationId" in result) || !result.applicationId) return { id: result.id };
				const [queued] = await db
					.select({ id: tables.applyQueueItem.id, takenAt: tables.applyQueueItem.takenAt })
					.from(tables.applyQueueItem)
					.where(
						and(
							eq(tables.applyQueueItem.userId, userId),
							eq(tables.applyQueueItem.applicationId, result.applicationId),
							isNull(tables.applyQueueItem.removedAt),
						),
					);
				if (queued && !queued.takenAt) await applyQueue.remove(userId, queued.id).catch(() => undefined);
				await db
					.update(tables.application)
					.set({ trashedAt: now })
					.where(
						and(
							eq(tables.application.id, result.applicationId),
							eq(tables.application.userId, userId),
							eq(tables.application.status, "saved"),
							isNull(tables.application.trashedAt),
						),
					);
				return { id: result.id };
			});
	},

	/** Accepts or rejects one draft. Accepting a letter writes it as a letter linked to the application; nothing is sent. */
	async decide(userId: string, rawInput: unknown) {
		const input = autopilotProposalDecisionSchema.parse(rawInput);
		const found = await db.transaction(async (tx) => {
			await lockUser(tx, userId);
			const [item] = await tx
				.select()
				.from(tables.autopilotItem)
				.where(and(eq(tables.autopilotItem.id, input.id), eq(tables.autopilotItem.userId, userId)))
				.for("update");
			if (!item) throw new ORPCError("NOT_FOUND");
			const proposal = item.proposals.find((entry) => entry.id === input.proposalId);
			if (!proposal) throw new ORPCError("NOT_FOUND");
			if (item.state === "dismissed") throw new ORPCError("CONFLICT", { message: "This item was dismissed." });
			if (proposal.status !== "pending") throw new ORPCError("CONFLICT", { message: "You already decided this one." });
			if (input.decision === "accept" && proposal.kind === "cover-letter" && hasBlank(proposal))
				throw new ORPCError("BAD_REQUEST", {
					message: "The letter still has a blank only you can fill. Answer the question about it first.",
				});
			// Mark first, under the lock: a second tap finds it decided and writes no second letter.
			const status = input.decision === "accept" ? "accepted" : "rejected";
			await tx
				.update(tables.autopilotItem)
				.set({ proposals: item.proposals.map((entry) => (entry.id === proposal.id ? { ...entry, status } : entry)) })
				.where(eq(tables.autopilotItem.id, item.id));
			return { item, proposal };
		});
		if (input.decision === "accept" && found.proposal.kind === "cover-letter" && found.item.applicationId) {
			try {
				const [application] = await db
					.select({
						resumeId: tables.application.resumeId,
						company: tables.application.company,
						role: tables.application.role,
					})
					.from(tables.application)
					.where(and(eq(tables.application.id, found.item.applicationId), eq(tables.application.userId, userId)));
				if (!application) throw new ORPCError("NOT_FOUND");
				await coverLetterService.create({
					userId,
					name: `${application.company} — ${application.role}`.slice(0, 100),
					content: found.proposal.html ?? "",
					applicationId: found.item.applicationId,
					...(application.resumeId ? { resumeId: application.resumeId } : {}),
				});
			} catch (error) {
				// The letter was not written: put the draft back so the person can try again.
				await db
					.update(tables.autopilotItem)
					.set({
						proposals: found.item.proposals,
					})
					.where(and(eq(tables.autopilotItem.id, found.item.id), eq(tables.autopilotItem.userId, userId)));
				throw error;
			}
		}
		return autopilotInbox.get(userId, input.id);
	},

	/** The person's own answer to a question autopilot could not answer for them. */
	async answer(userId: string, rawInput: unknown) {
		const input = autopilotAnswerInputSchema.parse(rawInput);
		const item = await db.transaction(async (tx) => {
			await lockUser(tx, userId);
			const [row] = await tx
				.select()
				.from(tables.autopilotItem)
				.where(and(eq(tables.autopilotItem.id, input.id), eq(tables.autopilotItem.userId, userId)))
				.for("update");
			if (!row) throw new ORPCError("NOT_FOUND");
			if (row.state === "dismissed") throw new ORPCError("CONFLICT", { message: "This item was dismissed." });
			const question = row.questions.find((entry) => entry.id === input.questionId);
			if (!question) throw new ORPCError("NOT_FOUND");
			if (question.answered) throw new ORPCError("CONFLICT", { message: "That question is already answered." });
			let proposals: AutopilotProposal[] = row.proposals;
			if (question.kind === "letter-reason" || question.kind === "letter-experience") {
				const [listing] = await tx
					.select({ company: tables.jobListing.company })
					.from(tables.jobListing)
					.where(eq(tables.jobListing.id, row.listingId));
				const blank = question.kind === "letter-reason" ? REASON_BLANK(listing?.company ?? "") : EXPERIENCE_BLANK;
				proposals = proposals.map((proposal) =>
					proposal.kind === "cover-letter" && proposal.status === "pending" && proposal.origin === "local"
						? fillBlank(proposal, blank, input.answer)
						: proposal,
				);
			} else if (question.kind === "choose-resume") {
				if (!row.applicationId) throw new ORPCError("CONFLICT", { message: "The application is gone." });
				const [resume] = await tx
					.select({ id: tables.resume.id })
					.from(tables.resume)
					.where(
						and(eq(tables.resume.id, input.answer), eq(tables.resume.userId, userId), isNull(tables.resume.trashedAt)),
					);
				if (!resume) throw new ORPCError("NOT_FOUND", { message: "That resume was not found." });
				await tx
					.update(tables.application)
					.set({ resumeId: resume.id })
					.where(and(eq(tables.application.id, row.applicationId), eq(tables.application.userId, userId)));
			} else if (question.kind === "skill-confirm") {
				const answer = input.answer.trim().toLowerCase();
				if (answer !== "yes" && answer !== "no") throw new ORPCError("BAD_REQUEST", { message: "Answer yes or no." });
				// Yes is the person confirming the skill: it joins their Knowledge and later tailoring may use it (D-083).
				if (answer === "yes" && question.subject) {
					const quote = `Yes, I have ${question.subject}.`;
					await tx
						.insert(tables.careerFact)
						.values({
							userId,
							text: question.subject,
							category: "skill",
							source: { kind: "manual", id: row.id, quote },
							sourceKey: createHash("sha256").update(`manual:${row.id}:${quote.toLowerCase()}`).digest("hex"),
						})
						.onConflictDoNothing();
				}
			} else
				throw new ORPCError("BAD_REQUEST", { message: "This one is settled outside the inbox: see the question." });
			const questions = row.questions.map((entry) => (entry.id === question.id ? { ...entry, answered: true } : entry));
			await tx
				.update(tables.autopilotItem)
				.set({ proposals, questions, state: stateOf(questions) })
				.where(eq(tables.autopilotItem.id, row.id));
			return { ...row, questions };
		});
		// A resume answer unblocks the queue.
		if (item.applicationId && stateOf(item.questions) === "ready")
			await queueIt(userId, item.id, item.applicationId, new Date());
		return autopilotInbox.get(userId, input.id);
	},
};
