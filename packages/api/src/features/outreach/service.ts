/**
 * The contact book and its outreach. Outreach is research, drafting and approval only (D-051). Nothing here can send: this feature imports no email
 * transport and calls no network. The person copies an approved message and sends it themselves.
 */
import type {
	ContactRelationship,
	OutreachContact,
	OutreachContactInput,
	OutreachContactUpdate,
	OutreachDraft,
	ReferralStatus,
} from "@reactive-resume/schema/workspace";
import type { z } from "zod";
import { createHash } from "node:crypto";
import { ORPCError } from "@orpc/client";
import { and, asc, count, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import {
	DAILY_OUTREACH_APPROVALS,
	outreachContactInputSchema,
	outreachContactUpdateSchema,
} from "@reactive-resume/schema/workspace";
import { lockUser } from "../documents/ownership";
import { findPlaceholder } from "../guide/rules";

type Contact = typeof tables.outreachContact.$inferSelect;
type Draft = typeof tables.outreachDraft.$inferSelect;

const sha = (value: string) => createHash("sha256").update(value).digest("hex");

/** Kept per account, so deleting a contact does not forget that they asked not to be written to. */
const emailHash = (userId: string, email: string) => sha(`${userId}\n${email.trim().toLowerCase()}`);

/** Names exactly what was approved: the recipient, the subject and the words. */
const payloadHash = (email: string, draft: Pick<Draft, "subject" | "body">) =>
	sha(JSON.stringify([email, draft.subject, draft.body]));

// A draft's own slots are written in square brackets, so any bracketed run still counts as unfinished.
const unfinished = (draft: Pick<Draft, "subject" | "body">) => {
	const text = `${draft.subject}\n${draft.body}`;
	return Boolean(findPlaceholder(text)) || /\[[^\]\n]{2,160}\]/.test(text);
};

async function approvalsLeft(reader: Pick<typeof db, "select">, userId: string, now: Date) {
	const [used] = await reader
		.select({ total: count() })
		.from(tables.outreachApproval)
		.where(
			and(
				eq(tables.outreachApproval.userId, userId),
				gt(tables.outreachApproval.createdAt, new Date(now.getTime() - 86_400_000)),
			),
		);
	return Math.max(0, DAILY_OUTREACH_APPROVALS - (used?.total ?? 0));
}

async function suppressedSet(userId: string) {
	const rows = await db
		.select({ hash: tables.outreachSuppression.emailHash })
		.from(tables.outreachSuppression)
		.where(eq(tables.outreachSuppression.userId, userId));
	return new Set(rows.map((row) => row.hash));
}

type State = { suppressed: boolean; replied: boolean; approvalsLeft: number };

function blockersFor(draft: Draft, email: string, state: State): OutreachDraft["blockers"] {
	const out: OutreachDraft["blockers"] = [];
	if (!email) out.push("no-address");
	if (draft.sentAt) out.push("already-sent");
	if (state.suppressed) out.push("suppressed");
	if (state.replied) out.push("replied");
	if (!draft.subject.trim() || !draft.body.trim()) out.push("empty");
	else if (unfinished(draft)) out.push("placeholder");
	if (state.approvalsLeft === 0 && draft.approvedHash !== payloadHash(email, draft)) out.push("daily-limit");
	return out;
}

function draftView(draft: Draft, email: string, state: State): OutreachDraft {
	const hash = payloadHash(email, draft);
	const blockers = blockersFor(draft, email, state);
	const approved = Boolean(email) && draft.approvedHash === hash && !state.suppressed && !state.replied;
	return {
		id: draft.id,
		applicationId: draft.applicationId,
		subject: draft.subject,
		body: draft.body,
		approvedAt: approved || draft.sentAt ? (draft.approvedAt?.toISOString() ?? null) : null,
		sentAt: draft.sentAt?.toISOString() ?? null,
		payloadHash: hash,
		blockers,
	};
}

async function ownContact(userId: string, id: string) {
	const [row] = await db
		.select()
		.from(tables.outreachContact)
		.where(and(eq(tables.outreachContact.id, id), eq(tables.outreachContact.userId, userId)));
	if (!row) throw new ORPCError("NOT_FOUND");
	return row;
}

async function ownDraft(userId: string, id: string) {
	const [row] = await db
		.select()
		.from(tables.outreachDraft)
		.where(and(eq(tables.outreachDraft.id, id), eq(tables.outreachDraft.userId, userId)));
	if (!row) throw new ORPCError("NOT_FOUND");
	return { draft: row, contact: await ownContact(userId, row.contactId) };
}

async function stateFor(userId: string, contact: Contact, now: Date): Promise<State> {
	const [suppressed, left] = await Promise.all([suppressedSet(userId), approvalsLeft(db, userId, now)]);
	return {
		suppressed: contact.email !== null && suppressed.has(emailHash(userId, contact.email)),
		replied: contact.repliedAt !== null,
		approvalsLeft: left,
	};
}

const viewDraft = async (userId: string, id: string, now: Date) => {
	const { draft, contact } = await ownDraft(userId, id);
	return draftView(draft, contact.email ?? "", await stateFor(userId, contact, now));
};

const personKey = (name: string, company: string) => `${name.trim().toLowerCase()}\n${company.trim().toLowerCase()}`;

/** People named on the person's own applications who are not in the book yet. Phone numbers are not copied. */
async function candidatesFor(userId: string, contacts: Contact[]) {
	const rows = await db
		.select({
			id: tables.application.id,
			company: tables.application.company,
			contacts: tables.application.contacts,
		})
		.from(tables.application)
		.where(and(eq(tables.application.userId, userId), isNull(tables.application.trashedAt)))
		.orderBy(desc(tables.application.updatedAt))
		.limit(500);
	const known = new Set(contacts.map((contact) => personKey(contact.name, contact.company)));
	const out: { name: string; role: string; company: string; email: string; applicationId: string }[] = [];
	for (const row of rows)
		for (const person of row.contacts ?? []) {
			const key = personKey(person.name ?? "", row.company);
			if (!person.name?.trim() || known.has(key) || out.length >= 20) continue;
			known.add(key);
			out.push({
				name: person.name.trim().slice(0, 120),
				role: (person.role ?? "").slice(0, 120),
				company: row.company.slice(0, 160),
				email: person.email ?? "",
				applicationId: row.id,
			});
		}
	return out;
}

/** An address is stored only with where it came from and the person's confirmation. */
function addressFrom(input: { email: string; emailSource: string; confirmed: boolean }, now: Date) {
	const email = input.email.trim().toLowerCase();
	if (!email) return { email: null, emailSource: "", confirmedAt: null };
	if (!input.emailSource.trim() || !input.confirmed)
		throw new ORPCError("BAD_REQUEST", {
			message: "Say where you got the address and confirm it is right before saving it.",
		});
	return { email, emailSource: input.emailSource.trim(), confirmedAt: now };
}

const details = (input: z.output<typeof outreachContactInputSchema>) => ({
	name: input.name,
	role: input.role,
	company: input.company,
	relationship: input.relationship,
	referral: input.referral,
	nextFollowUpOn: input.nextFollowUpOn,
	note: input.note,
	profileUrl: input.profileUrl,
});

const duplicateAddress = () => new ORPCError("CONFLICT", { message: "You already have a contact with this address." });

/** Voids approval of everything waiting for this person: a reply or an opt-out ends the thread. */
const voidApprovals = (userId: string, contactId: string) =>
	db
		.update(tables.outreachDraft)
		.set({ approvedAt: null, approvedHash: null })
		.where(
			and(
				eq(tables.outreachDraft.userId, userId),
				eq(tables.outreachDraft.contactId, contactId),
				isNull(tables.outreachDraft.sentAt),
			),
		);

export const outreachService = {
	async overview(userId: string, now = new Date()) {
		const [contacts, drafts, suppressed, left] = await Promise.all([
			db
				.select()
				.from(tables.outreachContact)
				.where(eq(tables.outreachContact.userId, userId))
				.orderBy(asc(tables.outreachContact.company), asc(tables.outreachContact.name))
				.limit(200),
			db
				.select()
				.from(tables.outreachDraft)
				.where(eq(tables.outreachDraft.userId, userId))
				.orderBy(desc(tables.outreachDraft.createdAt))
				.limit(500),
			suppressedSet(userId),
			approvalsLeft(db, userId, now),
		]);
		const list: OutreachContact[] = contacts.map((contact) => {
			const state = {
				suppressed: contact.email !== null && suppressed.has(emailHash(userId, contact.email)),
				replied: contact.repliedAt !== null,
				approvalsLeft: left,
			};
			return {
				id: contact.id,
				name: contact.name,
				role: contact.role,
				company: contact.company,
				email: contact.email,
				emailSource: contact.emailSource,
				confirmedAt: contact.confirmedAt?.toISOString() ?? null,
				relationship: contact.relationship as ContactRelationship,
				referral: contact.referral as ReferralStatus,
				nextFollowUpOn: contact.nextFollowUpOn,
				note: contact.note,
				profileUrl: contact.profileUrl,
				repliedAt: contact.repliedAt?.toISOString() ?? null,
				suppressed: state.suppressed,
				drafts: drafts
					.filter((draft) => draft.contactId === contact.id)
					.map((draft) => draftView(draft, contact.email ?? "", state)),
			};
		});
		return {
			contacts: list,
			candidates: await candidatesFor(userId, contacts),
			approvalsLeftToday: left,
			sendingAvailable: false as const,
		};
	},

	/** Everything is the person's own entry. lol never finds or guesses an address. */
	async addContact(userId: string, request: OutreachContactInput, now = new Date()) {
		// Parsed again here so every caller gets the same defaults.
		const input = outreachContactInputSchema.parse(request);
		const address = addressFrom(input, now);
		const [row] = await db
			.insert(tables.outreachContact)
			.values({ ...details(input), ...address, userId })
			.onConflictDoNothing()
			.returning({ id: tables.outreachContact.id });
		if (!row) throw duplicateAddress();
		return { id: row.id };
	},

	/** A changed address needs confirming again, and an opt-out follows the person to it. */
	async updateContact(userId: string, request: OutreachContactUpdate, now = new Date()) {
		const input = outreachContactUpdateSchema.parse(request);
		const contact = await ownContact(userId, input.id);
		const changed = input.email.trim().toLowerCase() !== (contact.email ?? "");
		const address = changed ? addressFrom(input, now) : {};
		if (changed && input.email) {
			const [taken] = await db
				.select({ id: tables.outreachContact.id })
				.from(tables.outreachContact)
				.where(
					and(
						eq(tables.outreachContact.userId, userId),
						eq(tables.outreachContact.email, input.email.trim().toLowerCase()),
					),
				);
			if (taken) throw duplicateAddress();
		}
		const wasSuppressed = contact.email !== null && (await suppressedSet(userId)).has(emailHash(userId, contact.email));
		if (changed && wasSuppressed && !input.email)
			throw new ORPCError("BAD_REQUEST", {
				message: 'Keep the address of someone you marked "don\'t write", so that stays on record.',
			});
		await db
			.update(tables.outreachContact)
			.set({ ...details(input), ...address })
			.where(and(eq(tables.outreachContact.id, input.id), eq(tables.outreachContact.userId, userId)));
		if (changed) {
			await voidApprovals(userId, input.id);
			if (wasSuppressed)
				await db
					.insert(tables.outreachSuppression)
					.values({ userId, emailHash: emailHash(userId, input.email) })
					.onConflictDoNothing();
		}
	},

	async deleteContact(userId: string, id: string) {
		await ownContact(userId, id);
		await db
			.delete(tables.outreachContact)
			.where(and(eq(tables.outreachContact.id, id), eq(tables.outreachContact.userId, userId)));
	},

	async setReplied(userId: string, id: string, replied: boolean, now = new Date()) {
		await ownContact(userId, id);
		await db
			.update(tables.outreachContact)
			.set({ repliedAt: replied ? now : null })
			.where(and(eq(tables.outreachContact.id, id), eq(tables.outreachContact.userId, userId)));
		if (replied) await voidApprovals(userId, id);
	},

	async setSuppressed(userId: string, id: string, suppressed: boolean) {
		const contact = await ownContact(userId, id);
		if (!contact.email) throw new ORPCError("BAD_REQUEST", { message: "This contact has no address to write to." });
		const hash = emailHash(userId, contact.email);
		if (suppressed) {
			await db.insert(tables.outreachSuppression).values({ userId, emailHash: hash }).onConflictDoNothing();
			await voidApprovals(userId, id);
		} else
			await db
				.delete(tables.outreachSuppression)
				.where(and(eq(tables.outreachSuppression.userId, userId), eq(tables.outreachSuppression.emailHash, hash)));
	},

	/** A plain template with the person's own chosen facts and slots they must fill. No model writes it. */
	async createDraft(userId: string, input: { contactId: string; applicationId: string | null; factIds: string[] }) {
		const contact = await ownContact(userId, input.contactId);
		if (!contact.email || !contact.confirmedAt)
			throw new ORPCError("BAD_REQUEST", { message: "Add and confirm an email address first." });
		const [[owner], [application], facts] = await Promise.all([
			db.select({ name: tables.user.name }).from(tables.user).where(eq(tables.user.id, userId)),
			input.applicationId
				? db
						.select({ id: tables.application.id, role: tables.application.role, company: tables.application.company })
						.from(tables.application)
						.where(
							and(
								eq(tables.application.id, input.applicationId),
								eq(tables.application.userId, userId),
								isNull(tables.application.trashedAt),
							),
						)
				: Promise.resolve([]),
			input.factIds.length
				? db
						.select({ id: tables.careerFact.id, text: tables.careerFact.text })
						.from(tables.careerFact)
						.where(
							and(
								eq(tables.careerFact.userId, userId),
								inArray(tables.careerFact.id, input.factIds),
								eq(tables.careerFact.status, "active"),
							),
						)
				: Promise.resolve([]),
		]);
		if (input.applicationId && !application) throw new ORPCError("NOT_FOUND");
		if (facts.length !== new Set(input.factIds).size) throw new ORPCError("NOT_FOUND");

		const subject = application
			? `The ${application.role} role at ${application.company}`
			: `A question about ${contact.company}`;
		const body = [
			`Hello ${contact.name},`,
			application
				? `I'm interested in the ${application.role} role at ${application.company}.`
				: "[Say why you are writing]",
			...(facts.length ? [`From my own record:\n${facts.map((fact) => `- ${fact.text}`).join("\n")}`] : []),
			"[Say what you are asking for, in one sentence]",
			"If this isn't something you can help with, there's no need to reply. Tell me if you'd rather I didn't write again.",
			owner?.name ?? "[Your name]",
		].join("\n\n");
		const [row] = await db
			.insert(tables.outreachDraft)
			.values({
				userId,
				contactId: contact.id,
				applicationId: application?.id ?? null,
				subject: subject.slice(0, 200),
				body: body.slice(0, 5000),
			})
			.returning({ id: tables.outreachDraft.id });
		if (!row) throw new ORPCError("INTERNAL_SERVER_ERROR");
		return viewDraft(userId, row.id, new Date());
	},

	/** Any change, however small, ends the earlier approval. */
	async updateDraft(userId: string, input: { id: string; subject: string; body: string }) {
		const { draft } = await ownDraft(userId, input.id);
		if (draft.sentAt)
			throw new ORPCError("CONFLICT", { message: "You recorded this as sent, so it is kept as it was." });
		if (draft.subject !== input.subject || draft.body !== input.body)
			await db
				.update(tables.outreachDraft)
				.set({ subject: input.subject, body: input.body, approvedAt: null, approvedHash: null })
				.where(and(eq(tables.outreachDraft.id, input.id), eq(tables.outreachDraft.userId, userId)));
		return viewDraft(userId, input.id, new Date());
	},

	/** Approval names one exact payload, and is checked under the account lock so the daily limit is exact. */
	async approve(userId: string, input: { id: string; payloadHash: string }, now = new Date()) {
		await db.transaction(async (tx) => {
			await lockUser(tx, userId);
			const [draft] = await tx
				.select()
				.from(tables.outreachDraft)
				.where(and(eq(tables.outreachDraft.id, input.id), eq(tables.outreachDraft.userId, userId)))
				.for("update");
			if (!draft) throw new ORPCError("NOT_FOUND");
			const [contact] = await tx
				.select()
				.from(tables.outreachContact)
				.where(and(eq(tables.outreachContact.id, draft.contactId), eq(tables.outreachContact.userId, userId)));
			if (!contact) throw new ORPCError("NOT_FOUND");
			const email = contact.email ?? "";
			const hash = payloadHash(email, draft);
			if (hash !== input.payloadHash)
				throw new ORPCError("CONFLICT", { message: "This draft changed. Read it again before approving." });
			if (draft.approvedHash === hash) return;
			const [suppression] = await tx
				.select()
				.from(tables.outreachSuppression)
				.where(
					and(
						eq(tables.outreachSuppression.userId, userId),
						eq(tables.outreachSuppression.emailHash, emailHash(userId, email)),
					),
				);
			const blockers = blockersFor(draft, email, {
				suppressed: Boolean(suppression),
				replied: contact.repliedAt !== null,
				approvalsLeft: await approvalsLeft(tx, userId, now),
			});
			if (blockers.length)
				throw new ORPCError("BAD_REQUEST", { message: "This draft can't be approved yet.", data: { blockers } });
			await tx.insert(tables.outreachApproval).values({ userId, createdAt: now });
			await tx
				.update(tables.outreachDraft)
				.set({ approvedAt: now, approvedHash: hash })
				.where(and(eq(tables.outreachDraft.id, draft.id), eq(tables.outreachDraft.userId, userId)));
		});
		return viewDraft(userId, input.id, now);
	},

	/** The person's own record that they sent the approved text themselves. */
	async recordSent(userId: string, id: string, now = new Date()) {
		const view = await viewDraft(userId, id, now);
		if (!view.approvedAt || view.sentAt)
			throw new ORPCError("BAD_REQUEST", { message: "Approve the current text first." });
		await db
			.update(tables.outreachDraft)
			.set({ sentAt: now })
			.where(and(eq(tables.outreachDraft.id, id), eq(tables.outreachDraft.userId, userId)));
		return viewDraft(userId, id, now);
	},

	async deleteDraft(userId: string, id: string) {
		await ownDraft(userId, id);
		await db
			.delete(tables.outreachDraft)
			.where(and(eq(tables.outreachDraft.id, id), eq(tables.outreachDraft.userId, userId)));
	},
};
