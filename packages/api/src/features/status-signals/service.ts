import type { SuggestedStatus } from "./classifier";
import type { StatusSignal } from "@reactive-resume/schema/workspace";
import { ORPCError } from "@orpc/client";
import { and, desc, eq, inArray, isNull, lt, ne, or } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { MAX_PASTED_MESSAGE } from "@reactive-resume/schema/workspace";
import { applicationService } from "../applications/service";
import { mentionsCompany } from "../guide/rules";
import { normalizeName } from "../listings/text";
import { classifyMessage, readMessage } from "./classifier";
import { readGmailCandidates } from "./gmail";

/** How long a suggestion is kept. See docs/product-v3/email-status-design.md. */
export const PENDING_DAYS = 30;
export const DECIDED_DAYS = 180;

const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000);

/** Removes suggestions past their keeping time, for one account or for all. */
export async function purgeStatusSignals(now = new Date(), userId?: string) {
	const signal = tables.statusSignal;
	await db
		.delete(signal)
		.where(
			and(
				userId ? eq(signal.userId, userId) : undefined,
				or(
					and(eq(signal.state, "pending"), lt(signal.createdAt, daysAgo(now, PENDING_DAYS))),
					and(ne(signal.state, "pending"), lt(signal.decidedAt, daysAgo(now, DECIDED_DAYS))),
				),
			),
		);
}

type Row = typeof tables.statusSignal.$inferSelect;

async function views(userId: string, rows: Row[]): Promise<StatusSignal[]> {
	const ids = [...new Set(rows.flatMap((row) => (row.applicationId ? [row.applicationId] : [])))];
	// The application is read through its owner, never through the suggestion's pointer alone.
	const applications = ids.length
		? await db
				.select({
					id: tables.application.id,
					company: tables.application.company,
					role: tables.application.role,
					status: tables.application.status,
				})
				.from(tables.application)
				.where(
					and(
						eq(tables.application.userId, userId),
						inArray(tables.application.id, ids),
						isNull(tables.application.trashedAt),
					),
				)
		: [];
	const byId = new Map(applications.map((row) => [row.id, row]));
	return rows.map((row) => ({
		id: row.id,
		suggestedStatus: row.suggestedStatus as SuggestedStatus,
		evidence: row.evidence,
		senderDomain: row.senderDomain,
		subject: row.subject,
		application: (row.applicationId && byId.get(row.applicationId)) || null,
		state: row.state as StatusSignal["state"],
		appliedStatus: row.appliedStatus as StatusSignal["appliedStatus"],
		createdAt: row.createdAt.toISOString(),
	}));
}

// A sender at one of these says nothing about which employer wrote.
const SHARED_DOMAINS =
	/(?:^|\.)(?:gmail|googlemail|outlook|hotmail|yahoo|icloud|proton|protonmail|greenhouse|greenhouse-mail|lever|hire\.lever|workday|myworkday|myworkdayjobs|ashbyhq|smartrecruiters|icims|taleo|successfactors|workable|recruitee|linkedin|indeed|naukri)\./;

/** The one application the message is clearly about, or null so the person chooses. */
async function matchApplication(userId: string, text: string, senderDomain: string | null) {
	const rows = await db
		.select({ id: tables.application.id, company: tables.application.company, role: tables.application.role })
		.from(tables.application)
		.where(and(eq(tables.application.userId, userId), isNull(tables.application.trashedAt)))
		.orderBy(desc(tables.application.updatedAt))
		.limit(500);
	const domain = senderDomain && !SHARED_DOMAINS.test(`${senderDomain}.`) ? senderDomain.split(".") : [];
	const found = rows.filter(
		(row) => mentionsCompany(text, row.company) || domain.includes(normalizeName(row.company).replaceAll(" ", "")),
	);
	if (found.length <= 1) return found[0]?.id ?? null;
	const lower = text.toLowerCase();
	const byRole = found.filter((row) => lower.includes(row.role.trim().toLowerCase()));
	return byRole.length === 1 ? (byRole[0]?.id ?? null) : null;
}

async function ownSignal(userId: string, id: string) {
	const [row] = await db
		.select()
		.from(tables.statusSignal)
		.where(and(eq(tables.statusSignal.id, id), eq(tables.statusSignal.userId, userId)));
	if (!row) throw new ORPCError("NOT_FOUND");
	return row;
}

export const statusSignalService = {
	async list(userId: string, now = new Date()) {
		await purgeStatusSignals(now, userId);
		const rows = await db
			.select()
			.from(tables.statusSignal)
			.where(eq(tables.statusSignal.userId, userId))
			.orderBy(desc(tables.statusSignal.createdAt))
			.limit(100);
		return views(userId, rows);
	},

	/**
	 * Reads a pasted message. The text lives only in this call: it is not stored, logged or sent anywhere. Nothing at
	 * all is stored unless the rules find a likely status change.
	 */
	async read(userId: string, pasted: string, now = new Date()): Promise<{ signal: StatusSignal | null }> {
		await purgeStatusSignals(now, userId);
		const message = readMessage(pasted);
		const found = classifyMessage(message);
		if (!found) return { signal: null };
		const applicationId = await matchApplication(
			userId,
			`${message.subject ?? ""}\n${message.body}`,
			message.senderDomain,
		);
		const pending = await db
			.select()
			.from(tables.statusSignal)
			.where(and(eq(tables.statusSignal.userId, userId), eq(tables.statusSignal.state, "pending")))
			.limit(101);
		const same = pending.find(
			(row) =>
				row.applicationId === applicationId && row.suggestedStatus === found.status && row.evidence === found.evidence,
		);
		if (same) return { signal: (await views(userId, [same]))[0] ?? null };
		if (pending.length > 100)
			throw new ORPCError("TOO_MANY_REQUESTS", { message: "Decide or delete some waiting suggestions first." });
		const [row] = await db
			.insert(tables.statusSignal)
			.values({
				userId,
				applicationId,
				suggestedStatus: found.status,
				evidence: found.evidence,
				senderDomain: message.senderDomain,
				subject: message.subject,
				createdAt: now,
			})
			.returning();
		return { signal: row ? ((await views(userId, [row]))[0] ?? null) : null };
	},

	/**
	 * Reads recent messages through the Gmail adapter, into the same suggestion step as a paste. No route calls this:
	 * nothing in lol can obtain a mailbox token. The flag is checked first, so it cannot run by accident.
	 */
	async readMailbox(userId: string, token: string, fetcher: typeof fetch = fetch, now = new Date()) {
		if (!env.FLAG_ENABLE_GMAIL)
			throw new ORPCError("FORBIDDEN", { message: "Reading a mailbox is switched off on this server." });
		let suggested = 0;
		for (const message of await readGmailCandidates(token, MAX_PASTED_MESSAGE, fetcher))
			if ((await this.read(userId, message.paste, now)).signal) suggested += 1;
		return { suggested };
	},

	/** The person's decision moves the application, with their own choice of application and status. */
	async confirm(userId: string, input: { id: string; applicationId: string; status: StatusSignal["suggestedStatus"] }) {
		const row = await ownSignal(userId, input.id);
		if (row.state !== "pending") throw new ORPCError("CONFLICT", { message: "This suggestion was already decided." });
		// Throws NOT_FOUND for an application that isn't theirs, before anything changes.
		await applicationService.update({ id: input.applicationId, userId, status: input.status });
		const [updated] = await db
			.update(tables.statusSignal)
			.set({
				state: "applied",
				applicationId: input.applicationId,
				appliedStatus: input.status,
				decidedAt: new Date(),
			})
			.where(and(eq(tables.statusSignal.id, row.id), eq(tables.statusSignal.userId, userId)))
			.returning();
		if (!updated) throw new ORPCError("NOT_FOUND");
		return (await views(userId, [updated]))[0] as StatusSignal;
	},

	async dismiss(userId: string, id: string) {
		const row = await ownSignal(userId, id);
		if (row.state !== "pending") return;
		await db
			.update(tables.statusSignal)
			.set({ state: "dismissed", decidedAt: new Date() })
			.where(and(eq(tables.statusSignal.id, id), eq(tables.statusSignal.userId, userId)));
	},

	async delete(userId: string, id: string) {
		await ownSignal(userId, id);
		await db
			.delete(tables.statusSignal)
			.where(and(eq(tables.statusSignal.id, id), eq(tables.statusSignal.userId, userId)));
	},

	async deleteAll(userId: string) {
		await db.delete(tables.statusSignal).where(eq(tables.statusSignal.userId, userId));
	},
};
