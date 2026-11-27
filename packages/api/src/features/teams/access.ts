/** Who is in a team. Someone outside it is told it doesn't exist. */
import type { DbOrTx } from "@reactive-resume/db/client";
import type { TeamRole } from "@reactive-resume/schema/teams";
import { ORPCError } from "@orpc/client";
import { and, eq } from "drizzle-orm";
import * as schema from "@reactive-resume/db/schema";
import { canManageTeam } from "@reactive-resume/schema/teams";

export type Membership = { team: typeof schema.team.$inferSelect; role: TeamRole };

/** `lock` takes the team row, so role changes and limits are decided one at a time. */
export async function membership(tx: DbOrTx, teamId: string, userId: string, lock = false): Promise<Membership> {
	const query = tx
		.select({ team: schema.team, role: schema.teamMember.role })
		.from(schema.team)
		.innerJoin(
			schema.teamMember,
			and(eq(schema.teamMember.teamId, schema.team.id), eq(schema.teamMember.userId, userId)),
		)
		.where(eq(schema.team.id, teamId));
	const [row] = lock ? await query.for("no key update", { of: schema.team }) : await query;
	if (!row) throw new ORPCError("NOT_FOUND");
	return row;
}

export async function manager(tx: DbOrTx, teamId: string, userId: string, lock = false) {
	const found = await membership(tx, teamId, userId, lock);
	if (!canManageTeam(found.role)) throw new ORPCError("FORBIDDEN", { message: "Only the team's admins can do this." });
	return found;
}

export const logTeam = (tx: DbOrTx, teamId: string, userId: string, action: string, detail = "") =>
	tx.insert(schema.teamEvent).values({ teamId, userId, action, detail: detail.slice(0, 200) });

export const refuse = (message: string) => new ORPCError("CONFLICT", { message });
