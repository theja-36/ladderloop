import type { TeamDetail, TeamRole } from "@reactive-resume/schema/teams";
import { createHash, randomBytes } from "node:crypto";
import { ORPCError } from "@orpc/client";
import { and, asc, count, desc, eq, gt, gte, inArray, isNull } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as schema from "@reactive-resume/db/schema";
import { canManageTeam, TEAM_LIMITS } from "@reactive-resume/schema/teams";
import { lockUser } from "../documents/ownership";
import { logTeam, manager, membership, refuse } from "./access";
import { releaseMember, reviewSummaries } from "./reviews";

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const DAY = 86_400_000;

async function list(userId: string) {
	const mine = await db
		.select({ id: schema.team.id, name: schema.team.name, role: schema.teamMember.role })
		.from(schema.teamMember)
		.innerJoin(schema.team, eq(schema.team.id, schema.teamMember.teamId))
		.where(eq(schema.teamMember.userId, userId))
		.orderBy(asc(schema.team.name));
	if (mine.length === 0) return [];
	const sizes = await db
		.select({ teamId: schema.teamMember.teamId, members: count() })
		.from(schema.teamMember)
		.where(
			inArray(
				schema.teamMember.teamId,
				mine.map((row) => row.id),
			),
		)
		.groupBy(schema.teamMember.teamId);
	return mine.map((row) => ({ ...row, members: sizes.find((size) => size.teamId === row.id)?.members ?? 1 }));
}

function create(userId: string, name: string) {
	return db.transaction(async (tx) => {
		await lockUser(tx, userId);
		const [owned] = await tx.select({ n: count() }).from(schema.team).where(eq(schema.team.ownerId, userId));
		if ((owned?.n ?? 0) >= TEAM_LIMITS.teamsOwned) throw refuse(`You can own ${TEAM_LIMITS.teamsOwned} teams at most.`);
		const [created] = await tx.insert(schema.team).values({ ownerId: userId, name }).returning();
		if (!created) throw new ORPCError("INTERNAL_SERVER_ERROR");
		await tx.insert(schema.teamMember).values({ teamId: created.id, userId, role: "owner" });
		await logTeam(tx, created.id, userId, "created", name);
		return { teamId: created.id };
	});
}

async function detail(userId: string, teamId: string, now = new Date()): Promise<TeamDetail> {
	const { team, role } = await membership(db, teamId, userId);
	const manages = canManageTeam(role);
	const [members, invites, resources, board, reviews, events] = await Promise.all([
		db
			.select({ userId: schema.teamMember.userId, name: schema.user.name, role: schema.teamMember.role })
			.from(schema.teamMember)
			.innerJoin(schema.user, eq(schema.user.id, schema.teamMember.userId))
			.where(eq(schema.teamMember.teamId, teamId))
			.orderBy(asc(schema.teamMember.createdAt)),
		manages
			? db
					.select({
						id: schema.teamInvite.id,
						email: schema.teamInvite.email,
						role: schema.teamInvite.role,
						expiresAt: schema.teamInvite.expiresAt,
					})
					.from(schema.teamInvite)
					.where(
						and(
							eq(schema.teamInvite.teamId, teamId),
							isNull(schema.teamInvite.acceptedAt),
							isNull(schema.teamInvite.revokedAt),
							gt(schema.teamInvite.expiresAt, now),
						),
					)
					.orderBy(desc(schema.teamInvite.createdAt))
			: [],
		db
			.select({ resource: schema.teamResource, author: schema.user.name })
			.from(schema.teamResource)
			.innerJoin(schema.user, eq(schema.user.id, schema.teamResource.userId))
			.where(eq(schema.teamResource.teamId, teamId))
			.orderBy(desc(schema.teamResource.createdAt)),
		team.sharingEnabled
			? db
					.select({
						applicationId: schema.application.id,
						userId: schema.teamSharedApplication.userId,
						member: schema.user.name,
						company: schema.application.company,
						role: schema.application.role,
						status: schema.application.status,
					})
					.from(schema.teamSharedApplication)
					.innerJoin(
						schema.application,
						and(
							eq(schema.application.id, schema.teamSharedApplication.applicationId),
							eq(schema.application.userId, schema.teamSharedApplication.userId),
							isNull(schema.application.trashedAt),
						),
					)
					.innerJoin(schema.user, eq(schema.user.id, schema.teamSharedApplication.userId))
					.where(eq(schema.teamSharedApplication.teamId, teamId))
					.orderBy(asc(schema.user.name), asc(schema.application.company))
			: [],
		reviewSummaries(db, teamId, userId, role, now),
		db
			.select({
				id: schema.teamEvent.id,
				actor: schema.user.name,
				action: schema.teamEvent.action,
				detail: schema.teamEvent.detail,
				createdAt: schema.teamEvent.createdAt,
			})
			.from(schema.teamEvent)
			.leftJoin(schema.user, eq(schema.user.id, schema.teamEvent.userId))
			.where(
				manages
					? eq(schema.teamEvent.teamId, teamId)
					: and(eq(schema.teamEvent.teamId, teamId), eq(schema.teamEvent.userId, userId)),
			)
			.orderBy(desc(schema.teamEvent.createdAt))
			.limit(100),
	]);
	return {
		id: team.id,
		name: team.name,
		role,
		sharingEnabled: team.sharingEnabled,
		requireApproval: team.requireApproval,
		members: members.map((member) => ({ ...member, you: member.userId === userId })),
		invites,
		resources: resources.map(({ resource, author }) => ({
			id: resource.id,
			title: resource.title,
			url: resource.url,
			note: resource.note,
			author,
			removable: manages || resource.userId === userId,
		})),
		board: board.map(({ userId: owner, ...row }) => ({ ...row, you: owner === userId })),
		reviews,
		events: events.map((event) => ({ ...event, actor: event.actor ?? "" })),
	};
}

async function saveSettings(
	userId: string,
	input: { teamId: string; name: string; sharingEnabled: boolean; requireApproval: boolean },
) {
	await db.transaction(async (tx) => {
		await manager(tx, input.teamId, userId, true);
		const { teamId, ...settings } = input;
		await tx.update(schema.team).set(settings).where(eq(schema.team.id, teamId));
		// Turning the board off takes what was on it off, so turning it on again shows nothing nobody chose again.
		if (!settings.sharingEnabled)
			await tx.delete(schema.teamSharedApplication).where(eq(schema.teamSharedApplication.teamId, teamId));
		await logTeam(tx, teamId, userId, "settings-changed");
	});
}

async function remove(userId: string, teamId: string) {
	await db.transaction(async (tx) => {
		const { role } = await membership(tx, teamId, userId, true);
		if (role !== "owner") throw new ORPCError("FORBIDDEN", { message: "Only the owner can delete the team." });
		await tx.delete(schema.team).where(eq(schema.team.id, teamId));
	});
}

function invite(userId: string, input: { teamId: string; email: string; role: TeamRole }, now = new Date()) {
	return db.transaction(async (tx) => {
		const { role } = await manager(tx, input.teamId, userId, true);
		if (input.role === "admin" && role !== "owner")
			throw new ORPCError("FORBIDDEN", { message: "Only the owner can invite an admin." });
		const [[size], [today]] = await Promise.all([
			tx.select({ n: count() }).from(schema.teamMember).where(eq(schema.teamMember.teamId, input.teamId)),
			tx
				.select({ n: count() })
				.from(schema.teamInvite)
				.where(
					and(
						eq(schema.teamInvite.teamId, input.teamId),
						gte(schema.teamInvite.createdAt, new Date(now.getTime() - DAY)),
					),
				),
		]);
		if ((size?.n ?? 0) >= TEAM_LIMITS.members) throw refuse(`A team holds ${TEAM_LIMITS.members} people at most.`);
		if ((today?.n ?? 0) >= TEAM_LIMITS.invitesPerDay)
			throw refuse(`A team can make ${TEAM_LIMITS.invitesPerDay} invitations a day. Try again tomorrow.`);
		// A new invitation to the same address replaces the old one.
		await tx
			.update(schema.teamInvite)
			.set({ revokedAt: now })
			.where(
				and(
					eq(schema.teamInvite.teamId, input.teamId),
					eq(schema.teamInvite.email, input.email),
					isNull(schema.teamInvite.acceptedAt),
					isNull(schema.teamInvite.revokedAt),
				),
			);
		const token = randomBytes(32).toString("base64url");
		const expiresAt = new Date(now.getTime() + TEAM_LIMITS.inviteDays * DAY);
		await tx.insert(schema.teamInvite).values({
			teamId: input.teamId,
			email: input.email,
			role: input.role,
			tokenHash: hash(token),
			createdAt: now,
			expiresAt,
		});
		await logTeam(tx, input.teamId, userId, "invited", `${input.email} · ${input.role}`);
		return { token, expiresAt };
	});
}

async function revokeInvite(userId: string, teamId: string, inviteId: string) {
	await db.transaction(async (tx) => {
		await manager(tx, teamId, userId, true);
		const [revoked] = await tx
			.update(schema.teamInvite)
			.set({ revokedAt: new Date() })
			.where(and(eq(schema.teamInvite.id, inviteId), eq(schema.teamInvite.teamId, teamId)))
			.returning({ email: schema.teamInvite.email });
		if (!revoked) throw new ORPCError("NOT_FOUND");
		await logTeam(tx, teamId, userId, "invite-revoked", revoked.email);
	});
}

/** The link works only for the account whose email was invited, so a forwarded link opens nothing. */
function accept(userId: string, email: string, token: string, now = new Date()) {
	return db.transaction(async (tx) => {
		const [found] = await tx
			.select()
			.from(schema.teamInvite)
			.where(eq(schema.teamInvite.tokenHash, hash(token)))
			.for("update");
		const usable =
			found && !found.acceptedAt && !found.revokedAt && found.expiresAt > now && found.email === email.toLowerCase();
		if (!usable)
			throw new ORPCError("NOT_FOUND", {
				message: "This invitation isn't valid for this account. Ask for a new one for the email you sign in with.",
			});
		const [member] = await tx
			.insert(schema.teamMember)
			.values({ teamId: found.teamId, userId, role: found.role })
			.onConflictDoNothing()
			.returning();
		await tx.update(schema.teamInvite).set({ acceptedAt: now }).where(eq(schema.teamInvite.id, found.id));
		if (member) await logTeam(tx, found.teamId, userId, "joined", found.role);
		return { teamId: found.teamId };
	});
}

/** Removing someone else, or leaving. Either way what they put in the team goes with them. */
async function removeMember(userId: string, teamId: string, memberId: string) {
	await db.transaction(async (tx) => {
		const { role } = await membership(tx, teamId, userId, true);
		const target = await membership(tx, teamId, memberId);
		const leaving = memberId === userId;
		if (target.role === "owner")
			throw refuse("The owner can't leave or be removed. Hand the team over or delete it first.");
		if (!leaving && !canManageTeam(role)) throw new ORPCError("FORBIDDEN");
		if (!leaving && target.role === "admin" && role !== "owner")
			throw new ORPCError("FORBIDDEN", { message: "Only the owner can remove an admin." });
		await releaseMember(tx, teamId, memberId);
		await tx
			.delete(schema.teamSharedApplication)
			.where(and(eq(schema.teamSharedApplication.teamId, teamId), eq(schema.teamSharedApplication.userId, memberId)));
		await tx
			.delete(schema.teamMember)
			.where(and(eq(schema.teamMember.teamId, teamId), eq(schema.teamMember.userId, memberId)));
		await logTeam(tx, teamId, userId, leaving ? "left" : "removed");
	});
}

async function changeRole(userId: string, input: { teamId: string; userId: string; role: TeamRole }) {
	await db.transaction(async (tx) => {
		const { role } = await membership(tx, input.teamId, userId, true);
		if (role !== "owner") throw new ORPCError("FORBIDDEN", { message: "Only the owner can change roles." });
		const target = await membership(tx, input.teamId, input.userId);
		if (input.userId === userId) throw refuse("Hand the team to someone else to stop being its owner.");
		const set = (memberId: string, next: TeamRole) =>
			tx
				.update(schema.teamMember)
				.set({ role: next })
				.where(and(eq(schema.teamMember.teamId, input.teamId), eq(schema.teamMember.userId, memberId)));
		if (input.role === "owner") {
			await set(userId, "admin");
			await tx.update(schema.team).set({ ownerId: input.userId }).where(eq(schema.team.id, input.teamId));
		}
		await set(input.userId, input.role);
		// Someone who may no longer review loses the documents they were reading.
		if (input.role === "member" && target.role !== "member")
			await tx
				.update(schema.teamReview)
				.set({ reviewerId: null, state: "requested" })
				.where(
					and(
						eq(schema.teamReview.teamId, input.teamId),
						eq(schema.teamReview.reviewerId, input.userId),
						inArray(schema.teamReview.state, ["assigned", "submitted"]),
					),
				);
		await logTeam(tx, input.teamId, userId, "role-changed", input.role);
	});
}

async function addResource(userId: string, input: { teamId: string; title: string; url: string; note: string }) {
	await db.transaction(async (tx) => {
		await membership(tx, input.teamId, userId, true);
		const [held] = await tx
			.select({ n: count() })
			.from(schema.teamResource)
			.where(eq(schema.teamResource.teamId, input.teamId));
		if ((held?.n ?? 0) >= TEAM_LIMITS.resources)
			throw refuse(`A team keeps ${TEAM_LIMITS.resources} resources at most.`);
		await tx.insert(schema.teamResource).values({ ...input, userId });
		await logTeam(tx, input.teamId, userId, "resource-added", input.title);
	});
}

async function removeResource(userId: string, teamId: string, resourceId: string) {
	await db.transaction(async (tx) => {
		const { role } = await membership(tx, teamId, userId, true);
		const [removed] = await tx
			.delete(schema.teamResource)
			.where(
				and(
					eq(schema.teamResource.id, resourceId),
					eq(schema.teamResource.teamId, teamId),
					canManageTeam(role) ? undefined : eq(schema.teamResource.userId, userId),
				),
			)
			.returning({ title: schema.teamResource.title });
		if (!removed) throw new ORPCError("NOT_FOUND");
		await logTeam(tx, teamId, userId, "resource-removed", removed.title);
	});
}

async function share(userId: string, input: { teamId: string; applicationId: string; shared: boolean }) {
	await db.transaction(async (tx) => {
		const { team } = await membership(tx, input.teamId, userId, true);
		const [owned] = await tx
			.select({ company: schema.application.company, role: schema.application.role })
			.from(schema.application)
			.where(and(eq(schema.application.id, input.applicationId), eq(schema.application.userId, userId)));
		if (!owned) throw new ORPCError("NOT_FOUND");
		const where = and(
			eq(schema.teamSharedApplication.teamId, input.teamId),
			eq(schema.teamSharedApplication.applicationId, input.applicationId),
		);
		if (!input.shared) {
			await tx.delete(schema.teamSharedApplication).where(where);
			return logTeam(tx, input.teamId, userId, "unshared");
		}
		if (!team.sharingEnabled) throw refuse("This team's board is turned off.");
		await tx
			.insert(schema.teamSharedApplication)
			.values({ teamId: input.teamId, userId, applicationId: input.applicationId })
			.onConflictDoNothing();
		await logTeam(tx, input.teamId, userId, "shared", `${owned.role} · ${owned.company}`);
	});
}

export const teamService = {
	list,
	create,
	detail,
	saveSettings,
	remove,
	invite,
	revokeInvite,
	accept,
	removeMember,
	changeRole,
	addResource,
	removeResource,
	share,
};
