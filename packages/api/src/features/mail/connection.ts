import { ORPCError } from "@orpc/client";
import { and, eq, lt } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { generateId } from "@reactive-resume/utils/string";
import { decryptCredential, encryptCredential } from "../ai/credentials";
import {
	consentUrl,
	exchangeCode,
	type Fetcher,
	GMAIL_SEND_SCOPE,
	MailError,
	mailboxAddress,
	pkcePair,
	refreshTokens,
	revokeToken,
} from "./gmail";

/**
 * A person's Gmail connection (D-086). Available only when the operator set FLAG_ENABLE_GMAIL and a Google client;
 * started from a signed-in session; tokens kept encrypted and never returned.
 */
const STATE_TTL_MS = 10 * 60_000;

export const redirectUri = () => `${env.APP_URL.replace(/\/+$/, "")}/api/mail/google/callback`;

export function mailAvailable() {
	return Boolean(env.FLAG_ENABLE_GMAIL && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.ENCRYPTION_SECRET);
}

const seal = (value: string) => encryptCredential(value).encryptedApiKey;
const open = (value: string) => decryptCredential(value);

export type MailStatus = {
	available: boolean;
	connected: boolean;
	address: string | null;
	canSend: boolean;
	broken: boolean;
	connectedAt: string | null;
};

export async function mailStatus(userId: string): Promise<MailStatus> {
	const [row] = await db.select().from(tables.mailConnection).where(eq(tables.mailConnection.userId, userId));
	return {
		available: mailAvailable(),
		connected: Boolean(row),
		address: row?.address ?? null,
		canSend: Boolean(row && !row.brokenAt && row.scopes.includes(GMAIL_SEND_SCOPE)),
		broken: Boolean(row?.brokenAt),
		connectedAt: row?.connectedAt.toISOString() ?? null,
	};
}

export async function isMailConnected(userId: string) {
	return (await mailStatus(userId)).canSend;
}

/** The Google consent address. The state row binds the callback to this person and expires in ten minutes. */
export async function startConnection(userId: string, returnTo: string, now = new Date()) {
	if (!mailAvailable())
		throw new ORPCError("PRECONDITION_FAILED", { message: "Gmail is not set up on this server yet." });
	const { verifier, challenge } = pkcePair();
	const state = generateId();
	await db
		.delete(tables.mailConnectState)
		.where(lt(tables.mailConnectState.createdAt, new Date(now.getTime() - STATE_TTL_MS)));
	await db.insert(tables.mailConnectState).values({ state, userId, verifier, returnTo, createdAt: now });
	return { url: consentUrl({ clientId: env.GOOGLE_CLIENT_ID ?? "", redirectUri: redirectUri(), state, challenge }) };
}

/**
 * Google's callback. The state must exist, be fresh, and belong to the person signed in now; it is used once. Returns
 * where to send the browser back to.
 */
export async function finishConnection(
	input: { state: string; code: string; sessionUserId: string | null },
	fetcher: Fetcher = fetch,
	now = new Date(),
): Promise<{ returnTo: string; ok: boolean }> {
	const [row] = await db
		.delete(tables.mailConnectState)
		.where(eq(tables.mailConnectState.state, input.state))
		.returning();
	if (!row || row.createdAt.getTime() < now.getTime() - STATE_TTL_MS || row.userId !== input.sessionUserId)
		return { returnTo: "/dashboard/settings", ok: false };
	try {
		const tokens = await exchangeCode(
			{
				clientId: env.GOOGLE_CLIENT_ID ?? "",
				clientSecret: env.GOOGLE_CLIENT_SECRET ?? "",
				redirectUri: redirectUri(),
				code: input.code,
				verifier: row.verifier,
			},
			fetcher,
			now,
		);
		const address = await mailboxAddress(tokens.accessToken, fetcher);
		const values = {
			address,
			accessToken: seal(tokens.accessToken),
			refreshToken: tokens.refreshToken ? seal(tokens.refreshToken) : null,
			expiresAt: tokens.expiresAt,
			scopes: tokens.scopes,
			connectedAt: now,
			brokenAt: null,
		};
		await db
			.insert(tables.mailConnection)
			.values({ userId: row.userId, ...values })
			.onConflictDoUpdate({ target: tables.mailConnection.userId, set: values });
		return { returnTo: row.returnTo, ok: true };
	} catch {
		return { returnTo: row.returnTo, ok: false };
	}
}

export async function disconnect(userId: string, fetcher: Fetcher = fetch) {
	const [row] = await db.delete(tables.mailConnection).where(eq(tables.mailConnection.userId, userId)).returning();
	if (row) {
		const token = row.refreshToken ?? row.accessToken;
		try {
			await revokeToken(open(token), fetcher);
		} catch {
			// The row is gone either way; Google drops an unused grant in time.
		}
	}
	return mailStatus(userId);
}

/** A usable access token, refreshed when it is about to expire. A refused token marks the connection broken. */
export async function accessToken(userId: string, fetcher: Fetcher = fetch, now = new Date()) {
	const [row] = await db.select().from(tables.mailConnection).where(eq(tables.mailConnection.userId, userId));
	if (!row || row.brokenAt) return null;
	if (row.expiresAt && row.expiresAt.getTime() > now.getTime())
		return { token: open(row.accessToken), address: row.address };
	if (!row.refreshToken) return null;
	try {
		const tokens = await refreshTokens(
			{
				clientId: env.GOOGLE_CLIENT_ID ?? "",
				clientSecret: env.GOOGLE_CLIENT_SECRET ?? "",
				refreshToken: open(row.refreshToken),
			},
			fetcher,
			now,
		);
		await db
			.update(tables.mailConnection)
			.set({
				accessToken: seal(tokens.accessToken),
				expiresAt: tokens.expiresAt,
				...(tokens.refreshToken ? { refreshToken: seal(tokens.refreshToken) } : {}),
			})
			.where(eq(tables.mailConnection.userId, userId));
		return { token: tokens.accessToken, address: row.address };
	} catch (error) {
		if (error instanceof MailError && (error.reason === "unauthorised" || error.reason === "refused"))
			await markBroken(userId, now);
		return null;
	}
}

export async function markBroken(userId: string, now = new Date()) {
	await db
		.update(tables.mailConnection)
		.set({ brokenAt: now })
		.where(and(eq(tables.mailConnection.userId, userId)));
}
