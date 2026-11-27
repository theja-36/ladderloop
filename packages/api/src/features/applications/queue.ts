import type { DbOrTx } from "@reactive-resume/db/client";
import type { ApplicationPacket, PacketSelection } from "@reactive-resume/schema/applications/autofill";
import type {
	QueueBlocker,
	QueueItem,
	QueueOverview,
	QueueRefusal,
	QueueWarning,
} from "@reactive-resume/schema/applications/queue";
import { ORPCError } from "@orpc/server";
import { and, asc, desc, eq, gte, isNull } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import {
	fillDestination,
	packetSelectionSchema,
	packetTargetSchema,
} from "@reactive-resume/schema/applications/autofill";
import { addressKey, QUEUE_LIMITS } from "@reactive-resume/schema/applications/queue";
import { lockUser } from "../documents/ownership";
import { activeApplications } from "./access";
import { applicationPackets } from "./packet";

type QueueRow = typeof tables.applyQueueItem.$inferSelect;
type Tracked = {
	id: string;
	company: string;
	role: string;
	status: string;
	sourceUrl: string | null;
	resumeId: string | null;
	coverLetterId: string | null;
	deadline: string | null;
};

const dayAgo = (now: Date) => new Date(now.getTime() - 86_400_000);
const sameRole = (a: Tracked, b: Tracked) =>
	a.company.trim().toLocaleLowerCase() === b.company.trim().toLocaleLowerCase() &&
	a.role.trim().toLocaleLowerCase() === b.role.trim().toLocaleLowerCase();

/** The person's tracked applications, the resumes still usable and the queue rows, read together. */
async function read(client: DbOrTx, userId: string) {
	const applications = await client
		.select({
			id: tables.application.id,
			company: tables.application.company,
			role: tables.application.role,
			status: tables.application.status,
			sourceUrl: tables.application.sourceUrl,
			resumeId: tables.application.resumeId,
			coverLetterId: tables.application.coverLetterId,
			deadline: tables.application.deadline,
		})
		.from(tables.application)
		.where(activeApplications(userId));
	const resumes = await client
		.select({ id: tables.resume.id })
		.from(tables.resume)
		.where(and(eq(tables.resume.userId, userId), isNull(tables.resume.trashedAt)));
	const rows = await client
		.select()
		.from(tables.applyQueueItem)
		.where(and(eq(tables.applyQueueItem.userId, userId), isNull(tables.applyQueueItem.removedAt)))
		.orderBy(asc(tables.applyQueueItem.createdAt), asc(tables.applyQueueItem.id));
	return {
		applications: new Map<string, Tracked>(applications.map((row) => [row.id, row])),
		resumes: new Set(resumes.map((row) => row.id)),
		rows,
	};
}

type Records = Awaited<ReturnType<typeof read>>;

/** What stops an application being taken, and what the person should know first. */
function checks(records: Records, application: Tracked, address: string | null, now: Date) {
	const blockers: QueueBlocker[] = [];
	const warnings: QueueWarning[] = [];
	if (application.status !== "saved") return { blockers: ["not-saved" as const], warnings };
	if (!application.resumeId || !records.resumes.has(application.resumeId)) blockers.push("no-resume");
	if (!address) blockers.push("no-address");
	else if (!fillDestination(address)) warnings.push("manual-site");
	if (application.deadline && application.deadline < now.toISOString().slice(0, 10)) blockers.push("deadline-passed");
	const applied = [...records.applications.values()].filter(
		(other) => other.id !== application.id && other.status !== "saved",
	);
	const key = addressKey(address);
	if (key && applied.some((other) => addressKey(other.sourceUrl) === key)) blockers.push("applied-at-address");
	else if (applied.some((other) => sameRole(other, application))) warnings.push("applied-same-role");
	if (!application.coverLetterId) warnings.push("no-letter");
	return { blockers, warnings };
}

const addressOf = (row: QueueRow | null, application: Tracked) => {
	const address = row?.selection?.targetUrl ?? application.sourceUrl;
	return address && packetTargetSchema.safeParse(address).success ? address : null;
};

function describe(records: Records, row: QueueRow, application: Tracked, now: Date): QueueItem {
	const targetUrl = addressOf(row, application);
	const recorded = application.status !== "saved";
	const found = checks(records, application, targetUrl, now);
	return {
		id: row.id,
		applicationId: application.id,
		company: application.company,
		role: application.role,
		targetUrl,
		destination: targetUrl ? fillDestination(targetUrl) : null,
		state: recorded ? "recorded" : row.takenAt ? "taken" : row.approvedAt ? "approved" : "needs-review",
		blockers: recorded ? [] : found.blockers,
		warnings: recorded ? [] : found.warnings,
		selection: row.selection,
		approvedAt: row.approvedAt,
		takenAt: row.takenAt,
	};
}

const log = (
	client: DbOrTx,
	userId: string,
	action: "added" | "approved" | "taken" | "removed" | "paused" | "resumed",
	application?: Tracked,
	at?: Date,
) =>
	client
		.insert(tables.applyQueueEvent)
		.values({
			userId,
			action,
			applicationId: application?.id ?? null,
			label: application ? `${application.role} at ${application.company}`.slice(0, 400) : "",
			...(at ? { at } : {}),
		})
		.returning({ id: tables.applyQueueEvent.id });

/** Applications handed out in the last day. Taking the same one again doesn't count twice. */
async function takenSince(client: DbOrTx, userId: string, now: Date) {
	const events = await client
		.select({ applicationId: tables.applyQueueEvent.applicationId, id: tables.applyQueueEvent.id })
		.from(tables.applyQueueEvent)
		.where(
			and(
				eq(tables.applyQueueEvent.userId, userId),
				eq(tables.applyQueueEvent.action, "taken"),
				gte(tables.applyQueueEvent.at, dayAgo(now)),
			),
		);
	return new Set(events.map((event) => event.applicationId ?? event.id));
}

async function paused(client: DbOrTx, userId: string) {
	const [state] = await client
		.select({ pausedAt: tables.applyQueueState.pausedAt })
		.from(tables.applyQueueState)
		.where(eq(tables.applyQueueState.userId, userId));
	return Boolean(state?.pausedAt);
}

/** An owned, still-queued row with its application, or nothing is said about it. */
function owned(records: Records, itemId: string) {
	const row = records.rows.find((entry) => entry.id === itemId);
	const application = row ? records.applications.get(row.applicationId) : undefined;
	if (!row || !application) throw new ORPCError("NOT_FOUND");
	return { row, application };
}

const blocked = () =>
	new ORPCError("CONFLICT", { message: "Something on this application needs fixing first. Reload the queue." });

export const applyQueue = {
	async overview(userId: string, now = new Date()): Promise<QueueOverview> {
		const records = await read(db, userId);
		const events = await db
			.select()
			.from(tables.applyQueueEvent)
			.where(eq(tables.applyQueueEvent.userId, userId))
			.orderBy(desc(tables.applyQueueEvent.at), desc(tables.applyQueueEvent.id))
			.limit(20);
		return {
			paused: await paused(db, userId),
			takenToday: (await takenSince(db, userId, now)).size,
			takenPerDay: QUEUE_LIMITS.takenPerDay,
			items: records.rows.flatMap((row) => {
				const application = records.applications.get(row.applicationId);
				return application ? [describe(records, row, application, now)] : [];
			}),
			events: events.map((event) => ({
				id: event.id,
				action: event.action as QueueOverview["events"][number]["action"],
				label: event.label,
				at: event.at,
			})),
		};
	},

	add(userId: string, applicationIds: string[], now = new Date()) {
		return db.transaction(async (tx) => {
			await lockUser(tx, userId);
			const records = await read(tx, userId);
			const refused: { applicationId: string; reason: QueueRefusal }[] = [];
			const queued = new Set(records.rows.map((row) => row.applicationId));
			const keys = new Set<string>();
			let open = 0;
			for (const row of records.rows) {
				const application = records.applications.get(row.applicationId);
				if (application?.status !== "saved") continue;
				open += 1;
				const key = addressKey(addressOf(row, application));
				if (key) keys.add(key);
			}
			let added = 0;
			for (const applicationId of applicationIds) {
				const application = records.applications.get(applicationId);
				const refuse = (reason: QueueRefusal) => refused.push({ applicationId, reason });
				if (!application) refuse("not-found");
				else if (application.status !== "saved") refuse("not-saved");
				else if (queued.has(applicationId)) refuse("queued");
				else if (open >= QUEUE_LIMITS.items) refuse("full");
				else {
					const address = addressOf(null, application);
					const key = addressKey(address);
					if (checks(records, application, address, now).blockers.includes("applied-at-address"))
						refuse("applied-at-address");
					else if (key && keys.has(key)) refuse("queued");
					else {
						await tx.insert(tables.applyQueueItem).values({ userId, applicationId });
						await log(tx, userId, "added", application);
						queued.add(applicationId);
						if (key) keys.add(key);
						open += 1;
						added += 1;
					}
				}
			}
			return { added, refused };
		});
	},

	/** Approval is bound to the packet's fingerprint: the exact contact details, answers, documents and address. */
	async approve(
		userId: string,
		input: { itemId: string; selection: PacketSelection; fingerprint: string },
		now = new Date(),
	) {
		const records = await read(db, userId);
		const { application } = owned(records, input.itemId);
		if (input.selection.applicationId !== application.id)
			throw new ORPCError("BAD_REQUEST", { message: "That review belongs to a different application." });
		if (checks(records, application, input.selection.targetUrl, now).blockers.length > 0) throw blocked();
		const review = await applicationPackets.review(userId, input.selection);
		if (review.fingerprint !== input.fingerprint)
			throw new ORPCError("CONFLICT", { message: "The details changed while you reviewed. Review them again." });
		await db.transaction(async (tx) => {
			await lockUser(tx, userId);
			const [row] = await tx
				.update(tables.applyQueueItem)
				.set({ selection: input.selection, fingerprint: input.fingerprint, approvedAt: now, takenAt: null })
				.where(
					and(
						eq(tables.applyQueueItem.id, input.itemId),
						eq(tables.applyQueueItem.userId, userId),
						isNull(tables.applyQueueItem.removedAt),
					),
				)
				.returning({ id: tables.applyQueueItem.id });
			if (!row) throw new ORPCError("NOT_FOUND");
			await log(tx, userId, "approved", application);
		});
	},

	/** Hands one approved packet to the person. Nothing goes to an employer. */
	async take(userId: string, itemId: string, resHeaders?: Headers, now = new Date()): Promise<ApplicationPacket> {
		// The day's allowance is reserved under the owner lock, so two requests at once can't both pass it.
		const reserved = await db.transaction(async (tx) => {
			await lockUser(tx, userId);
			if (await paused(tx, userId))
				throw new ORPCError("CONFLICT", { message: "The queue is paused. Resume it first." });
			const records = await read(tx, userId);
			const { row, application } = owned(records, itemId);
			const { selection, fingerprint } = row;
			if (!selection || !fingerprint) throw new ORPCError("CONFLICT", { message: "Review and approve it first." });
			if (checks(records, application, addressOf(row, application), now).blockers.length > 0) throw blocked();
			const taken = await takenSince(tx, userId, now);
			if (!taken.has(application.id) && taken.size >= QUEUE_LIMITS.takenPerDay)
				throw new ORPCError("TOO_MANY_REQUESTS", {
					message: "You've reached today's limit. Check what you've already taken, and come back tomorrow.",
				});
			const [event] = await log(tx, userId, "taken", application, now);
			// The database reorders an object's keys, and the packet's fingerprint reads them in the schema's order.
			return { selection: packetSelectionSchema.parse(selection), fingerprint, eventId: event?.id ?? "" };
		});
		try {
			const packet = await applicationPackets.export(
				userId,
				{ selection: reserved.selection, fingerprint: reserved.fingerprint, reviewed: true },
				resHeaders,
			);
			await db
				.update(tables.applyQueueItem)
				.set({ takenAt: now })
				.where(and(eq(tables.applyQueueItem.id, itemId), eq(tables.applyQueueItem.userId, userId)));
			return packet;
		} catch (error) {
			await db
				.delete(tables.applyQueueEvent)
				.where(and(eq(tables.applyQueueEvent.id, reserved.eventId), eq(tables.applyQueueEvent.userId, userId)));
			// The records moved on since the approval, so the approval no longer stands.
			if (error instanceof ORPCError && error.code === "CONFLICT")
				await db
					.update(tables.applyQueueItem)
					.set({ selection: null, fingerprint: null, approvedAt: null, takenAt: null })
					.where(and(eq(tables.applyQueueItem.id, itemId), eq(tables.applyQueueItem.userId, userId)));
			throw error;
		}
	},

	remove(userId: string, itemId: string) {
		return db.transaction(async (tx) => {
			await lockUser(tx, userId);
			const { application } = owned(await read(tx, userId), itemId);
			await tx
				.update(tables.applyQueueItem)
				.set({ removedAt: new Date() })
				.where(and(eq(tables.applyQueueItem.id, itemId), eq(tables.applyQueueItem.userId, userId)));
			await log(tx, userId, "removed", application);
		});
	},

	setPaused(userId: string, value: boolean) {
		return db.transaction(async (tx) => {
			await lockUser(tx, userId);
			const pausedAt = value ? new Date() : null;
			await tx
				.insert(tables.applyQueueState)
				.values({ userId, pausedAt })
				.onConflictDoUpdate({ target: tables.applyQueueState.userId, set: { pausedAt } });
			await log(tx, userId, value ? "paused" : "resumed");
		});
	},
};
