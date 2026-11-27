/**
 * Teams: a shared space a careers service, bootcamp or group of friends can run, with human review of documents.
 * A team sees only what a member chooses to put in it. lol supplies no reviewers: they are people the team invites.
 */
import z from "zod";
import { applicationStatusSchema } from "./applications/data";

export const TEAM_LIMITS = {
	teamsOwned: 5,
	members: 100,
	invitesPerDay: 20,
	inviteDays: 7,
	resources: 200,
	openReviews: 10,
	comments: 200,
} as const;

export const teamRoleSchema = z.enum(["owner", "admin", "reviewer", "member"]);
export type TeamRole = z.infer<typeof teamRoleSchema>;
export const canManageTeam = (role: TeamRole) => role === "owner" || role === "admin";
export const canReview = (role: TeamRole) => role !== "member";

export const reviewStateSchema = z.enum(["requested", "assigned", "submitted", "delivered", "closed", "withdrawn"]);
export type ReviewState = z.infer<typeof reviewStateSchema>;
export const OPEN_REVIEW_STATES: readonly ReviewState[] = ["requested", "assigned", "submitted"];

const id = z.string().trim().min(1).max(64);
const name = z.string().trim().min(1).max(80);
const line = z.strictObject({ key: z.string(), heading: z.string(), text: z.string() });
export type ReviewLine = z.infer<typeof line>;

export const teamIdSchema = z.strictObject({ teamId: id });
export const teamCreateSchema = z.strictObject({ name });
export const teamSettingsSchema = z.strictObject({
	teamId: id,
	name,
	sharingEnabled: z.boolean(),
	requireApproval: z.boolean(),
});
export const teamInviteSchema = z.strictObject({
	teamId: id,
	email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
	role: z.enum(["admin", "reviewer", "member"]),
});
export const teamAcceptSchema = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{32,64}$/) });
export const teamInviteIdSchema = z.strictObject({ teamId: id, inviteId: id });
export const teamMemberSchema = z.strictObject({ teamId: id, userId: id });
export const teamRoleChangeSchema = z.strictObject({ teamId: id, userId: id, role: teamRoleSchema });
export const teamResourceSchema = z.strictObject({
	teamId: id,
	title: z.string().trim().min(1).max(120),
	url: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(500)]),
	note: z.string().trim().max(2_000),
});
export const teamResourceIdSchema = z.strictObject({ teamId: id, resourceId: id });
export const teamShareSchema = z.strictObject({ teamId: id, applicationId: id, shared: z.boolean() });

export const reviewRequestSchema = z.strictObject({
	teamId: id,
	document: z.strictObject({ kind: z.enum(["resume", "letter"]), id }),
	question: z.string().trim().max(1_000),
	days: z.number().int().min(1).max(30),
	reviewerId: id.nullable(),
});
export const reviewIdSchema = z.strictObject({ reviewId: id });
export const reviewAssignSchema = z.strictObject({ reviewId: id, reviewerId: id });
export const reviewCommentSchema = z.strictObject({
	reviewId: id,
	lineKey: z.string().max(200).nullable(),
	body: z.string().trim().min(1).max(2_000),
});
export const reviewDecisionSchema = z.strictObject({ reviewId: id, approve: z.boolean() });

export const teamSummarySchema = z.strictObject({
	id: z.string(),
	name: z.string(),
	role: teamRoleSchema,
	members: z.number().int(),
});

export const reviewSummarySchema = z.strictObject({
	id: z.string(),
	title: z.string(),
	kind: z.enum(["resume", "letter"]),
	state: reviewStateSchema,
	requester: z.string(),
	reviewer: z.string().nullable(),
	/** What this person is to the review. */
	mine: z.boolean(),
	assignedToMe: z.boolean(),
	dueOn: z.string(),
	overdue: z.boolean(),
	createdAt: z.date(),
});

export const teamDetailSchema = z.strictObject({
	id: z.string(),
	name: z.string(),
	role: teamRoleSchema,
	sharingEnabled: z.boolean(),
	requireApproval: z.boolean(),
	members: z.array(z.strictObject({ userId: z.string(), name: z.string(), role: teamRoleSchema, you: z.boolean() })),
	/** Managers only; empty for everyone else. */
	invites: z.array(z.strictObject({ id: z.string(), email: z.string(), role: teamRoleSchema, expiresAt: z.date() })),
	resources: z.array(
		z.strictObject({
			id: z.string(),
			title: z.string(),
			url: z.string(),
			note: z.string(),
			author: z.string(),
			removable: z.boolean(),
		}),
	),
	board: z.array(
		z.strictObject({
			applicationId: z.string(),
			member: z.string(),
			you: z.boolean(),
			company: z.string(),
			role: z.string(),
			status: applicationStatusSchema,
		}),
	),
	reviews: z.array(reviewSummarySchema),
	/** Managers see everyone's actions; others see their own. */
	events: z.array(
		z.strictObject({ id: z.string(), actor: z.string(), action: z.string(), detail: z.string(), createdAt: z.date() }),
	),
});

export const reviewDetailSchema = reviewSummarySchema.extend({
	teamId: z.string(),
	teamName: z.string(),
	question: z.string(),
	requireApproval: z.boolean(),
	/** Null when this person may not read the document. */
	lines: z.array(line).nullable(),
	comments: z.array(
		z.strictObject({
			id: z.string(),
			author: z.string(),
			lineKey: z.string().nullable(),
			body: z.string(),
			createdAt: z.date(),
		}),
	),
	can: z.strictObject({
		comment: z.boolean(),
		submit: z.boolean(),
		decide: z.boolean(),
		assign: z.boolean(),
		close: z.boolean(),
		withdraw: z.boolean(),
	}),
	/** Who could be assigned, for managers. */
	reviewers: z.array(z.strictObject({ userId: z.string(), name: z.string() })),
});
export type TeamDetail = z.infer<typeof teamDetailSchema>;
export type ReviewDetail = z.infer<typeof reviewDetailSchema>;
export type ReviewSummary = z.infer<typeof reviewSummarySchema>;
