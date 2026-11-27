import { ORPCError } from "@orpc/server";
import z from "zod";
import {
	reviewAssignSchema,
	reviewCommentSchema,
	reviewDecisionSchema,
	reviewDetailSchema,
	reviewIdSchema,
	reviewRequestSchema,
	teamAcceptSchema,
	teamCreateSchema,
	teamDetailSchema,
	teamIdSchema,
	teamInviteIdSchema,
	teamInviteSchema,
	teamMemberSchema,
	teamResourceIdSchema,
	teamResourceSchema,
	teamRoleChangeSchema,
	teamSettingsSchema,
	teamShareSchema,
	teamSummarySchema,
} from "@reactive-resume/schema/teams";
import { protectedProcedure } from "../../context";
import { resumeMutationRateLimit } from "../../middleware/rate-limit";
import { reviewService } from "./reviews";
import { teamService } from "./service";

const tags = ["Teams"];

/** Deciding who is in a team is for a person at a browser, not a key or a connected app. */
const fromBrowser = protectedProcedure.use(({ context, next }) => {
	if (context.authentication?.method !== "session")
		throw new ORPCError("FORBIDDEN", { message: "Manage team membership in a web browser." });
	return next();
});

const post = (path: `/${string}`, summary: string) => ({ method: "POST" as const, path, tags, summary });

// None of these is in the MCP allowlist.
export const teamsRouter = {
	list: protectedProcedure
		.route({ method: "GET", path: "/teams", tags, summary: "List your teams" })
		.input(z.strictObject({}).optional())
		.output(z.array(teamSummarySchema))
		.handler(({ context }) => teamService.list(context.user.id)),
	get: protectedProcedure
		.route({ method: "GET", path: "/teams/{teamId}", tags, summary: "Read one of your teams" })
		.input(teamIdSchema)
		.output(teamDetailSchema)
		.handler(({ context, input }) => teamService.detail(context.user.id, input.teamId)),
	create: fromBrowser
		.route(post("/teams", "Create a team"))
		.input(teamCreateSchema)
		.use(resumeMutationRateLimit)
		.output(teamIdSchema)
		.handler(({ context, input }) => teamService.create(context.user.id, input.name)),
	saveSettings: fromBrowser
		.route(post("/teams/settings", "Change a team's name and rules"))
		.input(teamSettingsSchema)
		.output(z.void())
		.handler(({ context, input }) => teamService.saveSettings(context.user.id, input)),
	remove: fromBrowser
		.route(post("/teams/remove", "Delete a team you own"))
		.input(teamIdSchema)
		.output(z.void())
		.handler(({ context, input }) => teamService.remove(context.user.id, input.teamId)),
	invite: fromBrowser
		.route(post("/teams/invites", "Make an invitation link. Nothing is emailed"))
		.input(teamInviteSchema)
		.use(resumeMutationRateLimit)
		.output(z.object({ token: z.string(), expiresAt: z.date() }))
		.handler(({ context, input }) => teamService.invite(context.user.id, input)),
	revokeInvite: fromBrowser
		.route(post("/teams/invites/revoke", "Cancel an invitation"))
		.input(teamInviteIdSchema)
		.output(z.void())
		.handler(({ context, input }) => teamService.revokeInvite(context.user.id, input.teamId, input.inviteId)),
	accept: fromBrowser
		.route(post("/teams/invites/accept", "Join a team with an invitation made for your email"))
		.input(teamAcceptSchema)
		.use(resumeMutationRateLimit)
		.output(teamIdSchema)
		.handler(({ context, input }) => teamService.accept(context.user.id, context.user.email, input.token)),
	removeMember: fromBrowser
		.route(post("/teams/members/remove", "Remove a member, or leave"))
		.input(teamMemberSchema)
		.output(z.void())
		.handler(({ context, input }) => teamService.removeMember(context.user.id, input.teamId, input.userId)),
	changeRole: fromBrowser
		.route(post("/teams/members/role", "Change a member's role"))
		.input(teamRoleChangeSchema)
		.output(z.void())
		.handler(({ context, input }) => teamService.changeRole(context.user.id, input)),
	addResource: protectedProcedure
		.route(post("/teams/resources", "Add a resource for the team"))
		.input(teamResourceSchema)
		.use(resumeMutationRateLimit)
		.output(z.void())
		.handler(({ context, input }) => teamService.addResource(context.user.id, input)),
	removeResource: protectedProcedure
		.route(post("/teams/resources/remove", "Remove a team resource"))
		.input(teamResourceIdSchema)
		.output(z.void())
		.handler(({ context, input }) => teamService.removeResource(context.user.id, input.teamId, input.resourceId)),
	share: fromBrowser
		.route(post("/teams/board", "Put one of your applications on a team's board, or take it off"))
		.input(teamShareSchema)
		.output(z.void())
		.handler(({ context, input }) => teamService.share(context.user.id, input)),
	reviews: {
		get: protectedProcedure
			.route({ method: "GET", path: "/team-reviews/{reviewId}", tags, summary: "Read a review you are part of" })
			.input(reviewIdSchema)
			.output(reviewDetailSchema)
			.handler(({ context, input }) => reviewService.detail(context.user.id, input.reviewId)),
		request: fromBrowser
			.route(post("/team-reviews", "Ask for a review of one document"))
			.input(reviewRequestSchema)
			.use(resumeMutationRateLimit)
			.output(reviewIdSchema)
			.handler(({ context, input }) => reviewService.request(context.user.id, input)),
		assign: protectedProcedure
			.route(post("/team-reviews/assign", "Assign a reviewer"))
			.input(reviewAssignSchema)
			.output(z.void())
			.handler(({ context, input }) => reviewService.assign(context.user.id, input.reviewId, input.reviewerId)),
		comment: protectedProcedure
			.route(post("/team-reviews/comments", "Comment on a review"))
			.input(reviewCommentSchema)
			.use(resumeMutationRateLimit)
			.output(z.void())
			.handler(({ context, input }) => reviewService.comment(context.user.id, input)),
		submit: protectedProcedure
			.route(post("/team-reviews/submit", "Send a finished review"))
			.input(reviewIdSchema)
			.output(z.void())
			.handler(({ context, input }) => reviewService.submit(context.user.id, input.reviewId)),
		decide: protectedProcedure
			.route(post("/team-reviews/decide", "Approve a review for delivery, or return it"))
			.input(reviewDecisionSchema)
			.output(z.void())
			.handler(({ context, input }) => reviewService.decide(context.user.id, input.reviewId, input.approve)),
		close: protectedProcedure
			.route(post("/team-reviews/close", "Close a delivered review"))
			.input(reviewIdSchema)
			.output(z.void())
			.handler(({ context, input }) => reviewService.close(context.user.id, input.reviewId)),
		withdraw: protectedProcedure
			.route(post("/team-reviews/withdraw", "Withdraw a request and delete its copy and comments"))
			.input(reviewIdSchema)
			.output(z.void())
			.handler(({ context, input }) => reviewService.withdraw(context.user.id, input.reviewId)),
	},
};
