/** The account export's share of team records: only what this person is, shared, asked for or wrote. */
import { eq } from "drizzle-orm";
import z from "zod";
import { db } from "@reactive-resume/db/client";
import * as schema from "@reactive-resume/db/schema";

export const teamExportShape = {
	teamMemberships: z.array(z.object({ team: z.string(), role: z.string(), createdAt: z.date() })).optional(),
	teamBoardShares: z.array(z.object({ team: z.string(), applicationId: z.string(), createdAt: z.date() })).optional(),
	teamResources: z
		.array(z.object({ team: z.string(), title: z.string(), url: z.string(), note: z.string(), createdAt: z.date() }))
		.optional(),
	teamReviewRequests: z
		.array(
			z.object({
				team: z.string(),
				title: z.string(),
				state: z.string(),
				question: z.string(),
				lines: z.array(z.unknown()),
				dueOn: z.string(),
				createdAt: z.date(),
			}),
		)
		.optional(),
	teamReviewComments: z.array(z.object({ reviewId: z.string(), body: z.string(), createdAt: z.date() })).optional(),
};

export async function exportTeamData(userId: string) {
	const { team, teamMember, teamSharedApplication, teamResource, teamReview, teamReviewComment } = schema;
	const [teamMemberships, teamBoardShares, teamResources, teamReviewRequests, teamReviewComments] = await Promise.all([
		db
			.select({ team: team.name, role: teamMember.role, createdAt: teamMember.createdAt })
			.from(teamMember)
			.innerJoin(team, eq(team.id, teamMember.teamId))
			.where(eq(teamMember.userId, userId)),
		db
			.select({
				team: team.name,
				applicationId: teamSharedApplication.applicationId,
				createdAt: teamSharedApplication.createdAt,
			})
			.from(teamSharedApplication)
			.innerJoin(team, eq(team.id, teamSharedApplication.teamId))
			.where(eq(teamSharedApplication.userId, userId)),
		db
			.select({
				team: team.name,
				title: teamResource.title,
				url: teamResource.url,
				note: teamResource.note,
				createdAt: teamResource.createdAt,
			})
			.from(teamResource)
			.innerJoin(team, eq(team.id, teamResource.teamId))
			.where(eq(teamResource.userId, userId)),
		db
			.select({
				team: team.name,
				title: teamReview.title,
				state: teamReview.state,
				question: teamReview.question,
				lines: teamReview.lines,
				dueOn: teamReview.dueOn,
				createdAt: teamReview.createdAt,
			})
			.from(teamReview)
			.innerJoin(team, eq(team.id, teamReview.teamId))
			.where(eq(teamReview.requesterId, userId)),
		db
			.select({
				reviewId: teamReviewComment.reviewId,
				body: teamReviewComment.body,
				createdAt: teamReviewComment.createdAt,
			})
			.from(teamReviewComment)
			.where(eq(teamReviewComment.userId, userId)),
	]);
	return { teamMemberships, teamBoardShares, teamResources, teamReviewRequests, teamReviewComments };
}
