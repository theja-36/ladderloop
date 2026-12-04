import { and, eq, isNull, lte, or } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";

/**
 * Keeping LinkedIn current (D-078): for people who asked for it, a weekly notice that the coach's list for the week is
 * ready. LadderLoop never signs in to LinkedIn or posts there; the person makes each change themselves.
 */
const WEEK_MS = 7 * 86_400_000;
const PER_TICK = 200;

export async function runLinkedinWeekly(now = new Date()) {
	const due = await db
		.update(tables.autopilotSettings)
		.set({ lastLinkedinNoticeAt: now })
		.where(
			and(
				eq(tables.autopilotSettings.linkedinWeekly, true),
				isNull(tables.autopilotSettings.pausedAt),
				or(
					isNull(tables.autopilotSettings.lastLinkedinNoticeAt),
					lte(tables.autopilotSettings.lastLinkedinNoticeAt, new Date(now.getTime() - WEEK_MS)),
				),
			),
		)
		.returning({ userId: tables.autopilotSettings.userId });
	for (const { userId } of due.slice(0, PER_TICK))
		await db
			.insert(tables.careerNotification)
			.values({
				userId,
				key: `linkedin-week:${now.toISOString().slice(0, 10)}`,
				notice: { type: "linkedin-week" },
				url: "/dashboard/career/linkedin",
			})
			.onConflictDoNothing();
	return { notified: due.length };
}
