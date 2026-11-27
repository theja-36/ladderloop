/**
 * Human review of one document: asked for, assigned, commented on, optionally approved by a second manager, delivered
 * and closed. The document text is a copy that only the people each step needs can read.
 */
import type { DbOrTx } from "@reactive-resume/db/client";
import type { ReviewDetail, ReviewState, ReviewSummary, TeamRole } from "@reactive-resume/schema/teams";
import { ORPCError } from "@orpc/client";
import { and, asc, count, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as schema from "@reactive-resume/db/schema";
import { canManageTeam, canReview, OPEN_REVIEW_STATES, TEAM_LIMITS } from "@reactive-resume/schema/teams";
import { logTeam, membership, refuse } from "./access";
import { letterLines, resumeLines } from "./snapshot";

type Review = typeof schema.teamReview.$inferSelect;
const DAY = 86_400_000;
const today = (now: Date) => now.toISOString().slice(0, 10);

/** What one person is to one review. Everything they may see or do follows from this. */
export function reviewAccess(
	review: Pick<Review, "requesterId" | "reviewerId" | "state">,
	userId: string,
	role: TeamRole,
) {
	const requester = review.requesterId === userId;
	const reviewer = review.reviewerId === userId && canReview(role);
	const manages = canManageTeam(role);
	const state = review.state;
	const delivered = state === "delivered" || state === "closed";
	// A manager reads the document only while it waits for their approval.
	const approver = manages && state === "submitted" && !requester && !reviewer;
	return {
		visible: requester || reviewer || manages,
		read: requester || (reviewer && ["assigned", "submitted", "delivered"].includes(state)) || approver,
		/** The reviewer's comments reach the person who asked only once delivered. */
		comments: (requester && delivered) || reviewer || approver,
		comment: (reviewer && (state === "assigned" || state === "delivered")) || (requester && state === "delivered"),
		submit: reviewer && state === "assigned",
		decide: approver,
		assign: manages && (state === "requested" || state === "assigned"),
		close: requester && state === "delivered",
		withdraw: requester && !["closed", "withdrawn"].includes(state),
	};
}

export async function reviewSummaries(
	tx: DbOrTx,
	teamId: string,
	userId: string,
	role: TeamRole,
	now: Date,
	reviewId?: string,
): Promise<ReviewSummary[]> {
	const rows = await tx
		.select()
		.from(schema.teamReview)
		.where(
			and(
				eq(schema.teamReview.teamId, teamId),
				reviewId ? eq(schema.teamReview.id, reviewId) : undefined,
				canManageTeam(role)
					? undefined
					: or(eq(schema.teamReview.requesterId, userId), eq(schema.teamReview.reviewerId, userId)),
			),
		)
		.orderBy(desc(schema.teamReview.createdAt));
	const people = rows.flatMap((row) => [row.requesterId, row.reviewerId ?? ""]);
	const names = people.length
		? await tx
				.select({ id: schema.user.id, name: schema.user.name })
				.from(schema.user)
				.where(inArray(schema.user.id, people))
		: [];
	const named = (id: string) => names.find((person) => person.id === id)?.name ?? "";
	return rows.map((row) => {
		const mine = row.requesterId === userId;
		// A title is the requester's document name, so managers who aren't part of the review don't get it.
		const seesTitle = mine || row.reviewerId === userId || row.state === "submitted";
		return {
			id: row.id,
			title: seesTitle ? row.title : "",
			kind: row.kind,
			state: row.state,
			requester: named(row.requesterId),
			reviewer: row.reviewerId ? named(row.reviewerId) : null,
			mine,
			assignedToMe: row.reviewerId === userId,
			dueOn: row.dueOn,
			overdue: OPEN_REVIEW_STATES.includes(row.state) && row.dueOn < today(now),
			createdAt: row.createdAt,
		};
	});
}

async function documentFor(tx: DbOrTx, userId: string, document: { kind: "resume" | "letter"; id: string }) {
	if (document.kind === "resume") {
		const [row] = await tx
			.select({ name: schema.resume.name, data: schema.resume.data })
			.from(schema.resume)
			.where(and(eq(schema.resume.id, document.id), eq(schema.resume.userId, userId), isNull(schema.resume.trashedAt)));
		if (!row) throw new ORPCError("NOT_FOUND");
		return { title: row.name, lines: resumeLines(row.data) };
	}
	const [row] = await tx
		.select({ name: schema.coverLetter.name, content: schema.coverLetter.content })
		.from(schema.coverLetter)
		.where(
			and(
				eq(schema.coverLetter.id, document.id),
				eq(schema.coverLetter.userId, userId),
				isNull(schema.coverLetter.trashedAt),
			),
		);
	if (!row) throw new ORPCError("NOT_FOUND");
	return { title: row.name, lines: letterLines(row.content) };
}

/** A person who can be asked to review this one: in the team, allowed to review, and not the person asking. */
async function assertReviewer(tx: DbOrTx, teamId: string, reviewerId: string, requesterId: string, approval: boolean) {
	const target = await membership(tx, teamId, reviewerId);
	if (!canReview(target.role) || reviewerId === requesterId)
		throw refuse("Choose a reviewer or admin other than the person asking.");
	if (!approval) return;
	const managers = await tx
		.select({ userId: schema.teamMember.userId })
		.from(schema.teamMember)
		.where(and(eq(schema.teamMember.teamId, teamId), inArray(schema.teamMember.role, ["owner", "admin"])));
	if (!managers.some((entry) => entry.userId !== reviewerId && entry.userId !== requesterId))
		throw refuse("Approval is on and no other admin could approve this. Add an admin, or turn approval off.");
}

type Request = {
	teamId: string;
	document: { kind: "resume" | "letter"; id: string };
	question: string;
	days: number;
	reviewerId: string | null;
};

function request(userId: string, input: Request, now = new Date()) {
	return db.transaction(async (tx) => {
		const { team } = await membership(tx, input.teamId, userId, true);
		const [open] = await tx
			.select({ n: count() })
			.from(schema.teamReview)
			.where(
				and(
					eq(schema.teamReview.teamId, input.teamId),
					eq(schema.teamReview.requesterId, userId),
					inArray(schema.teamReview.state, [...OPEN_REVIEW_STATES]),
				),
			);
		if ((open?.n ?? 0) >= TEAM_LIMITS.openReviews)
			throw refuse(`You can have ${TEAM_LIMITS.openReviews} reviews open at once.`);
		const document = await documentFor(tx, userId, input.document);
		if (document.lines.length === 0) throw refuse("This document has no text to review yet.");
		if (input.reviewerId) await assertReviewer(tx, input.teamId, input.reviewerId, userId, team.requireApproval);
		const [created] = await tx
			.insert(schema.teamReview)
			.values({
				teamId: input.teamId,
				requesterId: userId,
				reviewerId: input.reviewerId,
				kind: input.document.kind,
				title: document.title,
				lines: document.lines,
				question: input.question,
				state: input.reviewerId ? "assigned" : "requested",
				dueOn: today(new Date(now.getTime() + input.days * DAY)),
				createdAt: now,
			})
			.returning({ id: schema.teamReview.id });
		if (!created) throw new ORPCError("INTERNAL_SERVER_ERROR");
		await logTeam(tx, input.teamId, userId, "review-requested");
		return { reviewId: created.id };
	});
}

/** The review, locked, with what this person may do. Someone with no part in it is told it doesn't exist. */
async function open(tx: DbOrTx, userId: string, reviewId: string, lock = false) {
	const query = tx.select().from(schema.teamReview).where(eq(schema.teamReview.id, reviewId));
	const [review] = lock ? await query.for("update") : await query;
	if (!review) throw new ORPCError("NOT_FOUND");
	const { team, role } = await membership(tx, review.teamId, userId);
	const access = reviewAccess(review, userId, role);
	if (!access.visible) throw new ORPCError("NOT_FOUND");
	return { review, team, role, access };
}

async function detail(userId: string, reviewId: string, now = new Date()): Promise<ReviewDetail> {
	const { review, team, role, access } = await open(db, userId, reviewId);
	const [summary] = await reviewSummaries(db, team.id, userId, role, now, review.id);
	if (!summary) throw new ORPCError("NOT_FOUND");
	const comments = access.comments
		? await db
				.select({
					id: schema.teamReviewComment.id,
					author: schema.user.name,
					lineKey: schema.teamReviewComment.lineKey,
					body: schema.teamReviewComment.body,
					createdAt: schema.teamReviewComment.createdAt,
				})
				.from(schema.teamReviewComment)
				.innerJoin(schema.user, eq(schema.user.id, schema.teamReviewComment.userId))
				.where(eq(schema.teamReviewComment.reviewId, review.id))
				.orderBy(asc(schema.teamReviewComment.createdAt))
		: [];
	const reviewers = access.assign
		? await db
				.select({ userId: schema.teamMember.userId, name: schema.user.name })
				.from(schema.teamMember)
				.innerJoin(schema.user, eq(schema.user.id, schema.teamMember.userId))
				.where(
					and(eq(schema.teamMember.teamId, team.id), inArray(schema.teamMember.role, ["owner", "admin", "reviewer"])),
				)
		: [];
	return {
		...summary,
		title: access.read ? review.title : summary.title,
		teamId: team.id,
		teamName: team.name,
		question: access.read ? review.question : "",
		requireApproval: team.requireApproval,
		lines: access.read ? review.lines : null,
		comments,
		can: {
			comment: access.comment,
			submit: access.submit,
			decide: access.decide,
			assign: access.assign,
			close: access.close,
			withdraw: access.withdraw,
		},
		reviewers: reviewers.filter((person) => person.userId !== review.requesterId),
	};
}

const move = (tx: DbOrTx, reviewId: string, state: ReviewState, extra: Partial<Review> = {}) =>
	tx
		.update(schema.teamReview)
		.set({ state, ...extra })
		.where(eq(schema.teamReview.id, reviewId));

type Open = Awaited<ReturnType<typeof open>>;

async function act(
	userId: string,
	reviewId: string,
	need: keyof Open["access"],
	apply: (tx: DbOrTx, opened: Open) => Promise<unknown>,
) {
	await db.transaction(async (tx) => {
		const opened = await open(tx, userId, reviewId, true);
		if (!opened.access[need]) throw refuse("That isn't possible for this review now.");
		await apply(tx, opened);
	});
}

const assign = (userId: string, reviewId: string, reviewerId: string) =>
	act(userId, reviewId, "assign", async (tx, { review, team }) => {
		await assertReviewer(tx, team.id, reviewerId, review.requesterId, team.requireApproval);
		// A new reviewer starts clean: the previous one's notes were never delivered.
		if (review.reviewerId && review.reviewerId !== reviewerId)
			await tx.delete(schema.teamReviewComment).where(eq(schema.teamReviewComment.reviewId, review.id));
		await move(tx, review.id, "assigned", { reviewerId });
		await logTeam(tx, team.id, userId, "review-assigned");
	});

const comment = (userId: string, input: { reviewId: string; lineKey: string | null; body: string }) =>
	act(userId, input.reviewId, "comment", async (tx, { review, team }) => {
		if (input.lineKey && !review.lines.some((line) => line.key === input.lineKey)) throw new ORPCError("BAD_REQUEST");
		const [held] = await tx
			.select({ n: count() })
			.from(schema.teamReviewComment)
			.where(eq(schema.teamReviewComment.reviewId, review.id));
		if ((held?.n ?? 0) >= TEAM_LIMITS.comments)
			throw refuse(`A review holds ${TEAM_LIMITS.comments} comments at most.`);
		await tx.insert(schema.teamReviewComment).values({ ...input, userId });
		await logTeam(tx, team.id, userId, "review-commented");
	});

const submit = (userId: string, reviewId: string, now = new Date()) =>
	act(userId, reviewId, "submit", async (tx, { review, team }) => {
		const [written] = await tx
			.select({ n: count() })
			.from(schema.teamReviewComment)
			.where(and(eq(schema.teamReviewComment.reviewId, review.id), eq(schema.teamReviewComment.userId, userId)));
		if (!written?.n) throw refuse("Write at least one comment before sending the review.");
		// A requester who is themselves a manager needs no second reading of their own review.
		const requester = await membership(tx, team.id, review.requesterId);
		const waits = team.requireApproval && !canManageTeam(requester.role);
		await move(tx, review.id, waits ? "submitted" : "delivered", waits ? {} : { deliveredAt: now });
		await logTeam(tx, team.id, userId, "review-submitted");
	});

const decide = (userId: string, reviewId: string, approve: boolean, now = new Date()) =>
	act(userId, reviewId, "decide", async (tx, { review, team }) => {
		await move(tx, review.id, approve ? "delivered" : "assigned", approve ? { deliveredAt: now } : {});
		await logTeam(tx, team.id, userId, approve ? "review-approved" : "review-returned");
	});

const close = (userId: string, reviewId: string, now = new Date()) =>
	act(userId, reviewId, "close", async (tx, { review, team }) => {
		await move(tx, review.id, "closed", { closedAt: now });
		await logTeam(tx, team.id, userId, "review-closed");
	});

/** The copy of the document and every comment are deleted; only that a review existed remains. */
async function erase(tx: DbOrTx, reviewId: string, now: Date) {
	await tx.delete(schema.teamReviewComment).where(eq(schema.teamReviewComment.reviewId, reviewId));
	await move(tx, reviewId, "withdrawn", { lines: [], question: "", title: "", closedAt: now });
}

const withdraw = (userId: string, reviewId: string, now = new Date()) =>
	act(userId, reviewId, "withdraw", async (tx, { review, team }) => {
		await erase(tx, review.id, now);
		await logTeam(tx, team.id, userId, "review-withdrawn");
	});

/** Someone is leaving a team: what they asked for is erased, and what they were reviewing needs someone else. */
export async function releaseMember(tx: DbOrTx, teamId: string, userId: string, now = new Date()) {
	const asked = await tx
		.select({ id: schema.teamReview.id })
		.from(schema.teamReview)
		.where(and(eq(schema.teamReview.teamId, teamId), eq(schema.teamReview.requesterId, userId)));
	for (const review of asked) await erase(tx, review.id, now);
	await tx
		.update(schema.teamReview)
		.set({ reviewerId: null, state: "requested" })
		.where(
			and(
				eq(schema.teamReview.teamId, teamId),
				eq(schema.teamReview.reviewerId, userId),
				inArray(schema.teamReview.state, ["assigned", "submitted"]),
			),
		);
}

export const reviewService = { request, detail, assign, comment, submit, decide, close, withdraw };
