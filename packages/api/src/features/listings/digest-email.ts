import type { ListingView } from "@reactive-resume/schema/listings";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { ORPCError } from "@orpc/client";
import { and, eq, isNull, lte, or } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { sendDigestMail } from "@reactive-resume/email/transport";
import { env } from "@reactive-resume/env/server";
import { APP_NAME } from "@reactive-resume/utils/brand";

/**
 * Saved-search digest email (docs/product-v2/digest-email.md). Everything here is opt-in, owner-only and bounded:
 * a person turns it on, each message goes to the verified address of that account only, one message per person per
 * day, and sample listings never appear in one. Real delivery needs the operator to set DIGEST_EMAIL_MODE=smtp.
 */

const MAX_ATTEMPTS = 3;
const RETRY_AFTER_MS = 10 * 60_000;
const RETRY_WINDOW_MS = 24 * 3_600_000;
const ITEMS_PER_SEARCH = 5;

export type DigestMatch = { searchName: string; total: number; items: DigestItem[] };
export type DigestItem = { title: string; company: string; place: string | null; pay: string | null };

export type DigestMessage = {
	to: string;
	subject: string;
	text: string;
	html: string;
	headers: Record<string, string>;
	key: string;
};

/** Where a rendered message goes. `outbox` keeps it on this machine; `smtp` hands it to the mail server. */
export type DigestTransport = {
	name: "outbox" | "smtp";
	/** Resolves true when handed over, false when this transport has nothing to send with. Throws on a delivery failure. */
	send(message: DigestMessage): Promise<boolean>;
};

export function resolveDigestTransport(mode = env.DIGEST_EMAIL_MODE): DigestTransport | null {
	if (mode === "outbox")
		return outboxTransport(env.DIGEST_EMAIL_OUTBOX_DIR ?? join(env.LOCAL_STORAGE_PATH ?? "data", "outbox"));
	if (mode === "smtp")
		return {
			name: "smtp",
			send: ({ to, subject, text, html, headers, key }) => sendDigestMail({ to, subject, text, html, headers, key }),
		};
	return null;
}

/** Writes each message as a JSON file (and a .txt copy to read). Nothing leaves the machine. */
export function outboxTransport(directory: string): DigestTransport {
	return {
		name: "outbox",
		async send(message) {
			const folder = resolve(directory);
			await mkdir(folder, { recursive: true });
			const stem = createHash("sha256").update(message.key).digest("hex").slice(0, 24);
			await writeFile(join(folder, `${stem}.json`), JSON.stringify(message, null, 2), { mode: 0o600 });
			await writeFile(
				join(folder, `${stem}.txt`),
				`To: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n`,
				{
					mode: 0o600,
				},
			);
			return true;
		},
	};
}

// ---- unsubscribe links ------------------------------------------------------------------------------------------

/** A link that needs no sign-in: the token proves the address owner's own message produced it. Not an expiring session. */
export function unsubscribeToken(userId: string): string {
	return createHmac("sha256", env.AUTH_SECRET).update(`listing-digest-unsubscribe:${userId}`).digest("base64url");
}

export function verifyUnsubscribeToken(userId: string, token: string): boolean {
	const expected = Buffer.from(unsubscribeToken(userId));
	const given = Buffer.from(token);
	return expected.length === given.length && timingSafeEqual(expected, given);
}

export const unsubscribeUrl = (userId: string) =>
	`${env.APP_URL}/api/digest/unsubscribe?u=${encodeURIComponent(userId)}&t=${unsubscribeToken(userId)}`;

// ---- rendering --------------------------------------------------------------------------------------------------

const escapeHtml = (value: string) =>
	value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const oneLine = (value: string) => value.replaceAll(/[\r\n]+/g, " ").trim();

/** Published pay exactly as the listing gave it. Nothing converted. */
export function payText(salary: ListingView["salary"]): string | null {
	if (!salary || (salary.min === null && salary.max === null)) return null;
	const range =
		salary.min !== null && salary.max !== null && salary.min !== salary.max
			? `${salary.min}–${salary.max}`
			: String(salary.min ?? salary.max);
	return `${range} ${salary.currency} per ${salary.period}`;
}

export function toDigestItem(listing: ListingView): DigestItem {
	return {
		title: oneLine(listing.title),
		company: oneLine(listing.company),
		place:
			[listing.city, listing.country].filter(Boolean).join(", ") ||
			(listing.arrangement === "remote" ? "Remote" : null),
		pay: payText(listing.salary),
	};
}

export function renderDigest(matches: DigestMatch[], unsubscribe: string) {
	const total = matches.reduce((sum, match) => sum + match.total, 0);
	const subject = `${APP_NAME}: ${total} new ${total === 1 ? "listing matches" : "listings match"} your saved searches`;
	const base = env.APP_URL;
	const lines: string[] = ["New listings since your last digest.", ""];
	const blocks: string[] = [];
	for (const match of matches) {
		lines.push(`${match.searchName} (${match.total} new)`);
		blocks.push(
			`<h2 style="font-size:16px;margin:20px 0 6px">${escapeHtml(match.searchName)} <span style="font-weight:400;color:#666">(${match.total} new)</span></h2><ul style="padding-left:18px;margin:0">`,
		);
		for (const item of match.items) {
			const detail = [item.company, item.place, item.pay ?? "Pay not published"].filter(Boolean).join(" · ");
			lines.push(`- ${item.title}: ${detail}`);
			blocks.push(
				`<li style="margin:4px 0"><strong>${escapeHtml(item.title)}</strong><br><span style="color:#555">${escapeHtml(detail)}</span></li>`,
			);
		}
		if (match.total > match.items.length) {
			const more = `…and ${match.total - match.items.length} more in Discover`;
			lines.push(more);
			blocks.push(`<li style="list-style:none;color:#555">${escapeHtml(more)}</li>`);
		}
		blocks.push("</ul>");
		lines.push("");
	}
	const discover = `${base}/dashboard/discover`;
	const manage = `${base}/dashboard/discover`;
	lines.push(
		`Open Discover: ${discover}`,
		"",
		"Why you got this: you turned on digest email and a saved search of yours has new matches. Listings are shown as their sources published them; a match is not a promise of an interview or a job.",
		`Change your searches or turn this off: ${manage}`,
		`Stop these emails now: ${unsubscribe}`,
	);
	const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:16px;color:#111"><h1 style="font-size:20px">New listings since your last digest</h1>${blocks.join("")}<p style="margin-top:24px"><a href="${escapeHtml(discover)}">Open Discover</a></p><p style="color:#666;font-size:13px">You're getting this because you turned on digest email and a saved search of yours has new matches. Listings are shown as their sources published them; a match is not a promise of an interview or a job.</p><p style="color:#666;font-size:13px"><a href="${escapeHtml(manage)}">Change your searches</a> · <a href="${escapeHtml(unsubscribe)}">Stop these emails</a></p></body></html>`;
	return { subject, text: lines.join("\n"), html };
}

// ---- preference -------------------------------------------------------------------------------------------------

export type EmailPreference = {
	enabled: boolean;
	/** What this environment does with a digest: nothing (in-app only), a local folder, or real SMTP. */
	mode: "off" | "outbox" | "smtp";
	/** Whether the account's address is verified, which delivery requires. */
	emailVerified: boolean;
	disabledReason: string | null;
};

export async function getEmailPreference(userId: string): Promise<EmailPreference> {
	const [account] = await db
		.select({ verified: tables.user.emailVerified })
		.from(tables.user)
		.where(eq(tables.user.id, userId))
		.limit(1);
	const [row] = await db
		.select()
		.from(tables.listingEmailPreference)
		.where(eq(tables.listingEmailPreference.userId, userId))
		.limit(1);
	return {
		enabled: row?.enabled ?? false,
		mode: env.DIGEST_EMAIL_MODE,
		emailVerified: account?.verified ?? false,
		disabledReason: row?.enabled ? null : (row?.disabledReason ?? null),
	};
}

export async function setEmailPreference(userId: string, enabled: boolean, reason = "user"): Promise<EmailPreference> {
	if (enabled) {
		const [account] = await db
			.select({ verified: tables.user.emailVerified })
			.from(tables.user)
			.where(eq(tables.user.id, userId))
			.limit(1);
		if (!account?.verified)
			throw new ORPCError("BAD_REQUEST", { message: "Verify your email address first, then turn this on." });
	}
	const now = new Date();
	await db
		.insert(tables.listingEmailPreference)
		.values({
			userId,
			enabled,
			enabledAt: enabled ? now : null,
			disabledAt: enabled ? null : now,
			disabledReason: enabled ? null : reason,
		})
		.onConflictDoUpdate({
			target: tables.listingEmailPreference.userId,
			set: enabled
				? { enabled: true, enabledAt: now, disabledAt: null, disabledReason: null }
				: { enabled: false, disabledAt: now, disabledReason: reason },
		});
	return getEmailPreference(userId);
}

/** From the unsubscribe link. Idempotent, and it never reveals whether the id belongs to an account. */
export async function unsubscribeFromLink(userId: string, token: string): Promise<boolean> {
	if (!verifyUnsubscribeToken(userId, token)) return false;
	const [account] = await db
		.select({ id: tables.user.id })
		.from(tables.user)
		.where(eq(tables.user.id, userId))
		.limit(1);
	if (account) await setEmailPreference(userId, false, "unsubscribe-link");
	return true;
}

// ---- queueing and delivery --------------------------------------------------------------------------------------

/** Who may be emailed: opted in, a verified address, not banned. Read again at send time, not just at queue time. */
async function recipient(userId: string): Promise<string | null> {
	const [row] = await db
		.select({
			email: tables.user.email,
			verified: tables.user.emailVerified,
			banned: tables.user.banned,
			banExpires: tables.user.banExpires,
			enabled: tables.listingEmailPreference.enabled,
		})
		.from(tables.user)
		.leftJoin(tables.listingEmailPreference, eq(tables.listingEmailPreference.userId, tables.user.id))
		.where(eq(tables.user.id, userId))
		.limit(1);
	if (!row || !row.enabled || !row.verified) return null;
	if (row.banned && (!row.banExpires || row.banExpires > new Date())) return null;
	return row.email;
}

/** Whether this person opted in, has a verified address and is not banned: the test every message passes. */
export async function canEmailUser(userId: string): Promise<boolean> {
	return (await recipient(userId)) !== null;
}

/**
 * Records one digest for a person, if they asked for email and this environment can deliver one. The (person, day) key
 * means a repeated tick, a retry or a second worker cannot create a second message. Returns whether a row was created.
 */
export async function queueDigestEmail(userId: string, matches: DigestMatch[], now = new Date()): Promise<boolean> {
	if (env.DIGEST_EMAIL_MODE === "off" || matches.length === 0) return false;
	if (!(await recipient(userId))) return false;
	const message = renderDigest(matches, unsubscribeUrl(userId));
	const inserted = await db
		.insert(tables.listingEmailDelivery)
		.values({
			userId,
			key: `digest:${now.toISOString().slice(0, 10)}`,
			listingCount: matches.reduce((sum, match) => sum + match.total, 0),
			message: { ...message, unsubscribeUrl: unsubscribeUrl(userId) },
		})
		.onConflictDoNothing()
		.returning({ id: tables.listingEmailDelivery.id });
	return inserted.length > 0;
}

/**
 * Sends what is waiting: at most `limit` messages per call, each tried up to three times at least ten minutes apart
 * and only within a day of being created. A message the transport cannot send is marked skipped, not retried.
 */
export async function deliverPendingDigests(
	now = new Date(),
	transport: DigestTransport | null = resolveDigestTransport(),
	limit = 25,
): Promise<{ sent: number; failed: number; skipped: number }> {
	const result = { sent: 0, failed: 0, skipped: 0 };
	const due = await db
		.select()
		.from(tables.listingEmailDelivery)
		.where(
			and(
				eq(tables.listingEmailDelivery.status, "pending"),
				or(
					isNull(tables.listingEmailDelivery.attemptedAt),
					lte(tables.listingEmailDelivery.attemptedAt, new Date(now.getTime() - RETRY_AFTER_MS)),
				),
			),
		)
		.limit(limit);
	for (const row of due) {
		const finish = (values: Partial<typeof tables.listingEmailDelivery.$inferInsert>) =>
			db
				.update(tables.listingEmailDelivery)
				.set(values)
				.where(and(eq(tables.listingEmailDelivery.id, row.id), eq(tables.listingEmailDelivery.status, "pending")));
		if (now.getTime() - row.createdAt.getTime() > RETRY_WINDOW_MS) {
			await finish({ status: "gave-up", reason: "expired", message: null });
			result.failed++;
			continue;
		}
		const to = await recipient(row.userId);
		if (!to || !row.message) {
			await finish({ status: "skipped", reason: "not-allowed", message: null });
			result.skipped++;
			continue;
		}
		if (!transport) {
			await finish({ status: "skipped", reason: "no-transport", message: null });
			result.skipped++;
			continue;
		}
		// Claim the attempt before the external call, so two workers never hand the same message to a transport.
		const claimed = await db
			.update(tables.listingEmailDelivery)
			.set({ attempts: row.attempts + 1, attemptedAt: now })
			.where(
				and(
					eq(tables.listingEmailDelivery.id, row.id),
					eq(tables.listingEmailDelivery.status, "pending"),
					eq(tables.listingEmailDelivery.attempts, row.attempts),
				),
			)
			.returning({ id: tables.listingEmailDelivery.id });
		if (claimed.length === 0) continue;
		try {
			const handedOver = await transport.send({
				to,
				subject: row.message.subject,
				text: row.message.text,
				html: row.message.html,
				headers: {
					"List-Unsubscribe": `<${row.message.unsubscribeUrl}>`,
					"List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
				},
				key: `${row.userId}:${row.key}`,
			});
			if (!handedOver) {
				await finish({
					status: "skipped",
					reason: "transport-not-configured",
					transport: transport.name,
					message: null,
				});
				result.skipped++;
				continue;
			}
			await finish({ status: "sent", transport: transport.name, sentAt: now, reason: null, message: null });
			result.sent++;
		} catch {
			result.failed++;
			if (row.attempts + 1 >= MAX_ATTEMPTS)
				await finish({ status: "gave-up", reason: "delivery-failed", message: null });
		}
	}
	return result;
}

export { ITEMS_PER_SEARCH };
