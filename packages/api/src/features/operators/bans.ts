import { ORPCError } from "@orpc/client";
import { and, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { isBannedNow, maskEmail, nameOf } from "./service";

/**
 * Banned accounts (D-090). A ban stops sign-in (the sign-in library refuses it) and every request by session, API key
 * or OAuth token (`findActiveUser` in the request context), and signs the account out everywhere at once. Operators
 * can't be banned (remove the role first) and nobody bans themself. The reason is kept for operators only: the
 * banned person sees the sign-in library's general message, never the reason.
 */

const DAY = 24 * 60 * 60 * 1000;
/** Stored on the user row, which the sign-in library may read; the real reason stays in the record. */
const STORED_REASON = "Banned by an operator";

const activeBan = (now: Date) =>
	and(eq(tables.user.banned, true), or(isNull(tables.user.banExpires), gt(tables.user.banExpires, now)));

const displayName = (row: { name: string; username: string }) => row.name.trim().slice(0, 120) || row.username;

export async function bansView(now = new Date()) {
	const banned = await db
		.select({
			id: tables.user.id,
			name: tables.user.name,
			username: tables.user.username,
			email: tables.user.email,
			banExpires: tables.user.banExpires,
		})
		.from(tables.user)
		.where(activeBan(now))
		.orderBy(tables.user.name)
		.limit(500);
	const bans = banned.length
		? await db
				.select()
				.from(tables.accountBanChange)
				.where(
					and(
						eq(tables.accountBanChange.action, "ban"),
						inArray(
							tables.accountBanChange.targetId,
							banned.map((row) => row.id),
						),
					),
				)
				.orderBy(desc(tables.accountBanChange.changedAt))
		: [];
	const history = await db
		.select()
		.from(tables.accountBanChange)
		.orderBy(desc(tables.accountBanChange.changedAt))
		.limit(50);
	return {
		banned: banned.map((row) => {
			const latest = bans.find((ban) => ban.targetId === row.id);
			return {
				id: row.id,
				name: row.name,
				username: row.username,
				emailMasked: maskEmail(row.email),
				reason: latest?.reason ?? null,
				bannedByName: latest?.changedByName ?? null,
				bannedAt: latest?.changedAt.toISOString() ?? null,
				expiresAt: row.banExpires?.toISOString() ?? null,
			};
		}),
		history: history.map((row) => ({
			id: row.id,
			action: row.action === "lift" ? ("lift" as const) : ("ban" as const),
			targetName: row.targetName,
			changedByName: row.changedByName,
			reason: row.reason,
			expiresAt: row.expiresAt?.toISOString() ?? null,
			changedAt: row.changedAt.toISOString(),
		})),
	};
}

async function lockTarget(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], userId: string) {
	const [target] = await tx.select().from(tables.user).where(eq(tables.user.id, userId)).for("update").limit(1);
	if (!target || target.isAnonymous) throw new ORPCError("NOT_FOUND", { message: "That account isn't there." });
	return target;
}

/** Bans an account until an operator lifts it, or for whole days, and ends all its sessions. */
export async function banAccount(changedBy: string, userId: string, reason: string, days?: number, now = new Date()) {
	if (userId === changedBy) throw new ORPCError("BAD_REQUEST", { message: "You can't ban your own account." });
	const changedByName = await nameOf(changedBy);
	const expiresAt = days ? new Date(now.getTime() + days * DAY) : null;
	await db.transaction(async (tx) => {
		const target = await lockTarget(tx, userId);
		if (target.role === "admin")
			throw new ORPCError("BAD_REQUEST", {
				message: "An operator can't be banned. Remove the operator role first.",
			});
		if (isBannedNow(target, now)) throw new ORPCError("CONFLICT", { message: "This account is already banned." });
		await tx
			.update(tables.user)
			.set({ banned: true, banReason: STORED_REASON, banExpires: expiresAt })
			.where(eq(tables.user.id, userId));
		await tx.delete(tables.session).where(eq(tables.session.userId, userId));
		await tx.insert(tables.accountBanChange).values({
			action: "ban",
			targetId: userId,
			targetName: displayName(target),
			changedBy,
			changedByName,
			reason: reason.trim(),
			expiresAt,
		});
	});
	return { ok: true as const };
}

/** Lifts a ban at once. The account signs in again as usual; nothing it held was removed by the ban. */
export async function liftBan(changedBy: string, userId: string, reason: string, now = new Date()) {
	const changedByName = await nameOf(changedBy);
	await db.transaction(async (tx) => {
		const target = await lockTarget(tx, userId);
		if (!isBannedNow(target, now)) throw new ORPCError("CONFLICT", { message: "This account isn't banned." });
		await tx
			.update(tables.user)
			.set({ banned: false, banReason: null, banExpires: null })
			.where(eq(tables.user.id, userId));
		await tx.insert(tables.accountBanChange).values({
			action: "lift",
			targetId: userId,
			targetName: displayName(target),
			changedBy,
			changedByName,
			reason: reason.trim(),
		});
	});
	return { ok: true as const };
}
