/**
 * A Gmail reader that is built and not connected. It runs only when the operator sets FLAG_ENABLE_GMAIL, and no
 * deployment may do that without the owner's written approval: `gmail.readonly` is a restricted scope needing Google
 * verification and a yearly security assessment (docs/product-v3/email-status-design.md). There is no sign-in flow
 * here, so there is no token to give it. It only reads, asks for few messages, and keeps nothing.
 */
import { emlAsPaste, MAX_EML_BYTES } from "@reactive-resume/utils/eml";

/** The narrowest scope that returns a message's words. `gmail.metadata` is restricted too and has no body. */
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

const BASE = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
const TIMEOUT_MS = 10_000;
export const GMAIL_MAX_MESSAGES = 20;

/** Only mail that reads like an application update, and only recent mail. */
export const GMAIL_QUERY =
	'newer_than:30d -category:promotions -category:social {subject:application subject:interview subject:offer "your application"}';

export class GmailError extends Error {
	constructor(
		readonly reason: "unauthorised" | "rate-limited" | "unavailable",
		readonly retryAfterSeconds: number | null = null,
	) {
		super(reason);
	}
}

async function get<T>(url: string, token: string, fetcher: typeof fetch): Promise<T> {
	const response = await fetcher(url, {
		headers: { authorization: `Bearer ${token}`, accept: "application/json" },
		redirect: "error",
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (response.status === 401 || response.status === 403) throw new GmailError("unauthorised");
	if (response.status === 429)
		throw new GmailError("rate-limited", Number(response.headers.get("retry-after")) || null);
	if (!response.ok) throw new GmailError("unavailable");
	return (await response.json()) as T;
}

const fromBase64Url = (value: string) => atob(value.replaceAll("-", "+").replaceAll("_", "/"));

/** Recent messages as pasted text, ready for the same reader and the same review step. */
export async function readGmailCandidates(token: string, limit: number, fetcher: typeof fetch = fetch) {
	const list = await get<{ messages?: { id: string }[] }>(
		`${BASE}?maxResults=${GMAIL_MAX_MESSAGES}&q=${encodeURIComponent(GMAIL_QUERY)}`,
		token,
		fetcher,
	);
	const out: { messageId: string; paste: string }[] = [];
	for (const { id } of (list.messages ?? []).slice(0, GMAIL_MAX_MESSAGES)) {
		const message = await get<{ raw?: string; sizeEstimate?: number }>(
			`${BASE}/${encodeURIComponent(id)}?format=raw`,
			token,
			fetcher,
		);
		if (!message.raw || (message.sizeEstimate ?? 0) > MAX_EML_BYTES) continue;
		const paste = emlAsPaste(fromBase64Url(message.raw), limit);
		if (paste) out.push({ messageId: id, paste });
	}
	return out;
}
