import { and, asc, eq, gte, isNotNull, isNull, lte } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { accessToken } from "../mail/connection";
import { addressOf, type Fetcher, sendMessage, threadMessages } from "../mail/gmail";
import { sendPush } from "../push/service";
import { classifyMessage } from "../status-signals/classifier";
import { inQuietHours } from "./rules";
import { readSettingsRow, toSettings } from "./settings";

/**
 * After an application was sent by email (D-084): watch its thread for the employer's reply and tell the person at
 * once (D-086), and, if they allowed it, send one polite follow-up when nobody replied (D-085).
 *
 * Only the threads autopilot started are read, and only their headers and Gmail's short snippet. A reply, a
 * rejection, the kill switch or a disconnected mailbox stops any follow-up. Each send is claimed in the database
 * first, so two workers never send two follow-ups.
 */
const DAY_MS = 86_400_000;
const WATCH_DAYS = 60;
const PER_TICK = 50;

export type MailJobDeps = { fetcher?: Fetcher; now?: Date };

type SendRow = typeof tables.autopilotSend.$inferSelect;

async function context(row: SendRow) {
	const [application] = row.applicationId
		? await db
				.select({ company: tables.application.company, role: tables.application.role })
				.from(tables.application)
				.where(and(eq(tables.application.id, row.applicationId), eq(tables.application.userId, row.userId)))
		: [];
	return { company: application?.company ?? "The employer", role: application?.role ?? "" };
}

/** Looks at one sent application's thread. Returns true when someone other than the person has written in it. */
async function checkReply(row: SendRow, token: string, own: string, deps: MailJobDeps, now: Date) {
	if (!row.threadId) return false;
	const messages = await threadMessages(token, row.threadId, deps.fetcher);
	const reply = messages.find(
		(message) => message.date.getTime() > row.sentAt.getTime() && addressOf(message.from) !== own.toLowerCase(),
	);
	if (!reply) return false;
	const [marked] = await db
		.update(tables.autopilotSend)
		.set({ replyAt: reply.date, stoppedAt: now })
		.where(and(eq(tables.autopilotSend.id, row.id), isNull(tables.autopilotSend.replyAt)))
		.returning({ id: tables.autopilotSend.id });
	if (!marked) return true;
	const { company, role } = await context(row);
	const reading = classifyMessage({
		subject: reply.subject,
		senderDomain: addressOf(reply.from).split("@")[1] ?? null,
		body: reply.snippet,
	});
	await db
		.insert(tables.careerNotification)
		.values({
			userId: row.userId,
			key: `reply:${row.id}`,
			notice: { type: "reply", company, role, status: reading?.status ?? null },
			url: row.applicationId ? `/dashboard/applications?applicationId=${row.applicationId}` : "/dashboard/applications",
		})
		.onConflictDoNothing();
	await sendPush(
		row.userId,
		{ kind: "reply", url: "/dashboard/applications" },
		{ ...(deps.fetcher ? { fetcher: deps.fetcher } : {}), now },
	).catch(() => 0);
	return true;
}

function followUpText(company: string, role: string) {
	return [
		"Hello,",
		"",
		`I wanted to follow up on my application for the ${role || "role"} at ${company}, which I sent recently. I remain very interested and would be glad to share anything else that helps.`,
		"",
		"Thank you for your time.",
	].join("\n");
}

/** One tick: replies first for every watched send, then due follow-ups. Bounded per tick. */
export async function runMailJobs(deps: MailJobDeps = {}) {
	const now = deps.now ?? new Date();
	const rows = await db
		.select()
		.from(tables.autopilotSend)
		.where(
			and(
				isNull(tables.autopilotSend.stoppedAt),
				isNotNull(tables.autopilotSend.threadId),
				gte(tables.autopilotSend.sentAt, new Date(now.getTime() - WATCH_DAYS * DAY_MS)),
			),
		)
		.orderBy(asc(tables.autopilotSend.sentAt))
		.limit(PER_TICK);
	const result = { checked: 0, replies: 0, followUps: 0 };
	for (const row of rows) {
		try {
			const mail = await accessToken(row.userId, deps.fetcher, now);
			if (!mail) continue;
			result.checked++;
			if (await checkReply(row, mail.token, mail.address, deps, now)) {
				result.replies++;
				continue;
			}
			const settings = toSettings(await readSettingsRow(row.userId));
			const { followUp } = settings;
			if (
				row.followUpAt ||
				!followUp.enabled ||
				!followUp.consentAt ||
				settings.paused ||
				inQuietHours(settings.quietHours, now) ||
				row.sentAt.getTime() > now.getTime() - followUp.afterDays * DAY_MS
			)
				continue;
			// The claim: only the worker that sets followUpAt sends.
			const [claimed] = await db
				.update(tables.autopilotSend)
				.set({ followUpAt: now })
				.where(
					and(
						eq(tables.autopilotSend.id, row.id),
						isNull(tables.autopilotSend.followUpAt),
						isNull(tables.autopilotSend.stoppedAt),
						lte(tables.autopilotSend.sentAt, new Date(now.getTime() - followUp.afterDays * DAY_MS)),
					),
				)
				.returning({ id: tables.autopilotSend.id });
			if (!claimed) continue;
			const { company, role } = await context(row);
			try {
				await sendMessage(
					mail.token,
					{
						from: mail.address,
						to: row.toAddress,
						subject: row.subject.startsWith("Re:") ? row.subject : `Re: ${row.subject}`,
						text: followUpText(company, role),
						threadId: row.threadId ?? undefined,
					},
					deps.fetcher,
				);
			} catch (error) {
				await db.update(tables.autopilotSend).set({ followUpAt: null }).where(eq(tables.autopilotSend.id, row.id));
				throw error;
			}
			// One follow-up only: the thread is still watched for a reply, but nothing more is sent.
			await db
				.insert(tables.careerNotification)
				.values({
					userId: row.userId,
					key: `followup-sent:${row.id}`,
					notice: { type: "followup-sent", company, role },
					url: row.applicationId
						? `/dashboard/applications?applicationId=${row.applicationId}`
						: "/dashboard/applications",
				})
				.onConflictDoNothing();
			await sendPush(
				row.userId,
				{ kind: "followup", url: "/dashboard/applications" },
				{ ...(deps.fetcher ? { fetcher: deps.fetcher } : {}), now },
			).catch(() => 0);
			result.followUps++;
		} catch (error) {
			console.error("[autopilot] Mail job failed for one send", { sendId: row.id, reason: (error as Error)?.name });
		}
	}
	return result;
}

/** The person said stop for one application: no follow-up will be sent for it. */
export async function stopFollowUp(userId: string, applicationId: string, now = new Date()) {
	await db
		.update(tables.autopilotSend)
		.set({ stoppedAt: now })
		.where(and(eq(tables.autopilotSend.userId, userId), eq(tables.autopilotSend.applicationId, applicationId)));
}
