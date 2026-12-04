/**
 * The Gmail API, as narrowly as the features need it (D-084, D-085, D-086): exchange and refresh a token, send a message
 * the person's settings allow, and read the messages in threads autopilot started. Every call takes a `fetcher` so
 * tests never reach Google. Nothing here decides whether to send: the callers do, under the person's consent.
 */
import { createHash, randomBytes } from "node:crypto";

export const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
export const GMAIL_READ_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
export const MAIL_SCOPES = ["openid", "email", GMAIL_SEND_SCOPE, GMAIL_READ_SCOPE] as const;

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const TIMEOUT_MS = 15_000;

export type Fetcher = typeof fetch;

export class MailError extends Error {
	constructor(
		readonly reason: "unauthorised" | "rate-limited" | "unavailable" | "refused",
		message = reason,
	) {
		super(message);
		this.name = "MailError";
	}
}

const base64url = (value: Buffer) => value.toString("base64url");

/** PKCE (RFC 7636): the verifier stays on the server, the challenge goes to Google. */
export function pkcePair() {
	const verifier = base64url(randomBytes(32));
	const challenge = base64url(createHash("sha256").update(verifier).digest());
	return { verifier, challenge };
}

export function consentUrl(input: { clientId: string; redirectUri: string; state: string; challenge: string }) {
	const params = new URLSearchParams({
		client_id: input.clientId,
		redirect_uri: input.redirectUri,
		response_type: "code",
		scope: MAIL_SCOPES.join(" "),
		access_type: "offline",
		prompt: "consent",
		include_granted_scopes: "true",
		state: input.state,
		code_challenge: input.challenge,
		code_challenge_method: "S256",
	});
	return `${AUTH_URL}?${params}`;
}

async function call(fetcher: Fetcher, url: string, init: RequestInit) {
	const response = await fetcher(url, { ...init, redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
	if (response.status === 401 || response.status === 403) throw new MailError("unauthorised");
	if (response.status === 429) throw new MailError("rate-limited");
	if (response.status === 400) throw new MailError("refused");
	if (!response.ok) throw new MailError("unavailable");
	return response;
}

export type TokenSet = { accessToken: string; refreshToken: string | null; expiresAt: Date; scopes: string[] };

function toTokens(body: Record<string, unknown>, now: Date, refreshToken: string | null): TokenSet {
	if (typeof body.access_token !== "string") throw new MailError("refused");
	const expiresIn = typeof body.expires_in === "number" ? body.expires_in : 3600;
	return {
		accessToken: body.access_token,
		refreshToken: typeof body.refresh_token === "string" ? body.refresh_token : refreshToken,
		expiresAt: new Date(now.getTime() + (expiresIn - 60) * 1000),
		scopes: typeof body.scope === "string" ? body.scope.split(" ") : [],
	};
}

export async function exchangeCode(
	input: { clientId: string; clientSecret: string; redirectUri: string; code: string; verifier: string },
	fetcher: Fetcher = fetch,
	now = new Date(),
): Promise<TokenSet> {
	const response = await call(fetcher, TOKEN_URL, {
		method: "POST",
		headers: { "content-type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			client_id: input.clientId,
			client_secret: input.clientSecret,
			redirect_uri: input.redirectUri,
			grant_type: "authorization_code",
			code: input.code,
			code_verifier: input.verifier,
		}),
	});
	return toTokens((await response.json()) as Record<string, unknown>, now, null);
}

export async function refreshTokens(
	input: { clientId: string; clientSecret: string; refreshToken: string },
	fetcher: Fetcher = fetch,
	now = new Date(),
): Promise<TokenSet> {
	const response = await call(fetcher, TOKEN_URL, {
		method: "POST",
		headers: { "content-type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			client_id: input.clientId,
			client_secret: input.clientSecret,
			grant_type: "refresh_token",
			refresh_token: input.refreshToken,
		}),
	});
	return toTokens((await response.json()) as Record<string, unknown>, now, input.refreshToken);
}

export async function revokeToken(token: string, fetcher: Fetcher = fetch) {
	await fetcher(REVOKE_URL, {
		method: "POST",
		headers: { "content-type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({ token }),
		redirect: "error",
		signal: AbortSignal.timeout(TIMEOUT_MS),
	}).catch(() => undefined);
}

export async function mailboxAddress(token: string, fetcher: Fetcher = fetch): Promise<string> {
	const response = await call(fetcher, `${API}/profile`, { headers: { authorization: `Bearer ${token}` } });
	const body = (await response.json()) as { emailAddress?: unknown };
	if (typeof body.emailAddress !== "string") throw new MailError("refused");
	return body.emailAddress;
}

// --- composing ------------------------------------------------------------------------------------------------------

/** Header values never carry a line break, so nothing the posting or the person wrote can add a header. */
const headerValue = (value: string) => value.replaceAll(/[\r\n]+/g, " ").trim();

const encodeWord = (value: string) =>
	/^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;

const wrap76 = (value: string) => value.replaceAll(/(.{76})/g, "$1\r\n");

export type Attachment = { filename: string; contentType: string; content: Uint8Array };

export type Outgoing = {
	from: string;
	to: string;
	subject: string;
	text: string;
	attachments?: Attachment[];
	/** A reply in an existing thread: the original Message-ID. */
	inReplyTo?: string | undefined;
};

/** An RFC 5322 message: plain text, UTF-8, with attachments when there are any. */
export function composeMessage(message: Outgoing, boundary = `ll-${randomBytes(12).toString("hex")}`): string {
	const head = [
		`From: ${headerValue(message.from)}`,
		`To: ${headerValue(message.to)}`,
		`Subject: ${encodeWord(headerValue(message.subject))}`,
		"MIME-Version: 1.0",
		...(message.inReplyTo
			? [`In-Reply-To: ${headerValue(message.inReplyTo)}`, `References: ${headerValue(message.inReplyTo)}`]
			: []),
	];
	const text = wrap76(Buffer.from(message.text, "utf8").toString("base64"));
	const attachments = message.attachments ?? [];
	if (attachments.length === 0)
		return [...head, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", text].join(
			"\r\n",
		);
	const parts = [
		`--${boundary}`,
		'Content-Type: text/plain; charset="UTF-8"',
		"Content-Transfer-Encoding: base64",
		"",
		text,
		...attachments.flatMap((file) => [
			`--${boundary}`,
			`Content-Type: ${headerValue(file.contentType)}; name="${headerValue(file.filename).replaceAll('"', "")}"`,
			`Content-Disposition: attachment; filename="${headerValue(file.filename).replaceAll('"', "")}"`,
			"Content-Transfer-Encoding: base64",
			"",
			wrap76(Buffer.from(file.content).toString("base64")),
		]),
		`--${boundary}--`,
	];
	return [...head, `Content-Type: multipart/mixed; boundary="${boundary}"`, "", ...parts].join("\r\n");
}

export async function sendMessage(
	token: string,
	message: Outgoing & { threadId?: string | undefined },
	fetcher: Fetcher = fetch,
): Promise<{ id: string; threadId: string }> {
	const raw = Buffer.from(composeMessage(message), "utf8").toString("base64url");
	const response = await call(fetcher, `${API}/messages/send`, {
		method: "POST",
		headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
		body: JSON.stringify({ raw, ...(message.threadId ? { threadId: message.threadId } : {}) }),
	});
	const body = (await response.json()) as { id?: unknown; threadId?: unknown };
	if (typeof body.id !== "string" || typeof body.threadId !== "string") throw new MailError("unavailable");
	return { id: body.id, threadId: body.threadId };
}

// --- reading --------------------------------------------------------------------------------------------------------

export type ThreadMessage = {
	id: string;
	from: string;
	subject: string;
	messageIdHeader: string | null;
	date: Date;
	snippet: string;
};

const header = (headers: { name?: string; value?: string }[] | undefined, name: string) =>
	headers?.find((entry) => entry.name?.toLowerCase() === name.toLowerCase())?.value ?? null;

/** The messages of one thread, oldest first, with only the headers and Gmail's short snippet. */
export async function threadMessages(token: string, threadId: string, fetcher: Fetcher = fetch) {
	const response = await call(
		fetcher,
		`${API}/threads/${encodeURIComponent(threadId)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Message-ID`,
		{ headers: { authorization: `Bearer ${token}` } },
	);
	const body = (await response.json()) as {
		messages?: {
			id?: string;
			internalDate?: string;
			snippet?: string;
			payload?: { headers?: { name?: string; value?: string }[] };
		}[];
	};
	const out: ThreadMessage[] = [];
	for (const message of body.messages ?? []) {
		if (!message.id) continue;
		out.push({
			id: message.id,
			from: header(message.payload?.headers, "From") ?? "",
			subject: header(message.payload?.headers, "Subject") ?? "",
			messageIdHeader: header(message.payload?.headers, "Message-ID"),
			date: new Date(Number(message.internalDate ?? 0)),
			snippet: (message.snippet ?? "").slice(0, 500),
		});
	}
	return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** The bare address in a From header: "Hiring <jobs@northwind.test>" is "jobs@northwind.test". */
export const addressOf = (from: string) => (/<([^>]+)>/.exec(from)?.[1] ?? from).trim().toLowerCase();
