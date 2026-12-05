import { ORPCError } from "@orpc/client";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";

/**
 * Operators are accounts with the admin role (D-087, D-089). They approve job sources, manage boards and import
 * sponsor registers, so the role is given only to a verified account, every change is recorded with a reason, and the
 * last operator can't be removed. Finding an account takes an exact email or username: nobody browses all users.
 */

const ADMIN = "admin";

/** A ban counts only while it lasts; the sign-in library clears an ended one at the next sign-in. */
export const isBannedNow = (row: { banned: boolean | null; banExpires: Date | null }, now = new Date()) =>
	Boolean(row.banned) && (!row.banExpires || row.banExpires > now);

export function maskEmail(email: string) {
	const [local = "", domain = ""] = email.split("@");
	return `${local.slice(0, 1)}•••@${domain}`;
}

export async function nameOf(userId: string) {
	const [row] = await db
		.select({ name: tables.user.name })
		.from(tables.user)
		.where(eq(tables.user.id, userId))
		.limit(1);
	return row?.name.trim().slice(0, 120) || "Operator";
}

export async function operatorsView(viewerId: string) {
	const operators = await db
		.select({
			id: tables.user.id,
			name: tables.user.name,
			username: tables.user.username,
			email: tables.user.email,
			twoFactorEnabled: tables.user.twoFactorEnabled,
		})
		.from(tables.user)
		.where(eq(tables.user.role, ADMIN))
		.orderBy(tables.user.name);
	const history = await db
		.select()
		.from(tables.operatorRoleChange)
		.orderBy(desc(tables.operatorRoleChange.changedAt))
		.limit(50);
	return {
		operators: operators.map((row) => ({ ...row, you: row.id === viewerId })),
		history: history.map((row) => ({
			id: row.id,
			action: row.action === "revoke" ? ("revoke" as const) : ("grant" as const),
			targetName: row.targetName,
			changedByName: row.changedByName,
			reason: row.reason,
			changedAt: row.changedAt.toISOString(),
		})),
	};
}

/** One account by exact email (any case) or username; null when there is none. Guest accounts are never found. */
export async function findAccount(query: string) {
	const value = query.trim();
	const [row] = await db
		.select({
			id: tables.user.id,
			name: tables.user.name,
			username: tables.user.username,
			email: tables.user.email,
			emailVerified: tables.user.emailVerified,
			role: tables.user.role,
			banned: tables.user.banned,
			banExpires: tables.user.banExpires,
		})
		.from(tables.user)
		.where(
			and(
				eq(tables.user.isAnonymous, false),
				value.includes("@")
					? sql`lower(${tables.user.email}) = lower(${value})`
					: sql`lower(${tables.user.username}) = lower(${value})`,
			),
		)
		.limit(1);
	if (!row) return null;
	return {
		id: row.id,
		name: row.name,
		username: row.username,
		emailMasked: maskEmail(row.email),
		emailVerified: row.emailVerified,
		isOperator: row.role === ADMIN,
		banned: isBannedNow(row),
	};
}

/** Gives the operator role to a verified account that isn't banned. Takes effect on that person's next request. */
export async function grantOperator(changedBy: string, userId: string, reason: string) {
	const changedByName = await nameOf(changedBy);
	await db.transaction(async (tx) => {
		// Lock the row so a ban made at the same moment can't slip past this check.
		const [target] = await tx.select().from(tables.user).where(eq(tables.user.id, userId)).for("update").limit(1);
		if (!target || target.isAnonymous) throw new ORPCError("NOT_FOUND", { message: "That account isn't there." });
		if (target.role === ADMIN) throw new ORPCError("CONFLICT", { message: "This account is already an operator." });
		if (!target.emailVerified)
			throw new ORPCError("BAD_REQUEST", {
				message: "Only an account with a verified email address can be an operator.",
			});
		if (isBannedNow(target)) throw new ORPCError("BAD_REQUEST", { message: "A banned account can't be an operator." });
		await tx.update(tables.user).set({ role: ADMIN }).where(eq(tables.user.id, userId));
		await tx.insert(tables.operatorRoleChange).values({
			action: "grant",
			targetId: userId,
			targetName: target.name.trim().slice(0, 120) || target.username,
			changedBy,
			changedByName,
			reason: reason.trim(),
		});
	});
	return { ok: true as const };
}

/**
 * Removes the operator role. Refused when it would leave no operator, so the screens can't lock everyone out. An
 * operator may remove themself while another remains.
 */
export async function revokeOperator(changedBy: string, userId: string, reason: string) {
	const changedByName = await nameOf(changedBy);
	await db.transaction(async (tx) => {
		// Lock the operator rows so two removals at once can't both pass the "not the last one" check.
		const admins = await tx.execute<{ id: string; name: string; username: string }>(
			sql`select id, name, username from "user" where role = ${ADMIN} for update`,
		);
		const target = admins.rows.find((row) => row.id === userId);
		if (!target) throw new ORPCError("NOT_FOUND", { message: "That account isn't an operator." });
		if (admins.rows.length <= 1)
			throw new ORPCError("CONFLICT", { message: "This is the last operator. Add another operator first." });
		await tx.update(tables.user).set({ role: "user" }).where(eq(tables.user.id, userId));
		await tx.insert(tables.operatorRoleChange).values({
			action: "revoke",
			targetId: userId,
			targetName: target.name.trim().slice(0, 120) || target.username,
			changedBy,
			changedByName,
			reason: reason.trim(),
		});
	});
	return { ok: true as const };
}
