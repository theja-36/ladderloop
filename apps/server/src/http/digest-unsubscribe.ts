import { unsubscribeFromLink, verifyUnsubscribeToken } from "@reactive-resume/api/features/listings/digest-email";
import { APP_NAME } from "@reactive-resume/utils/brand";

const headers = {
	"Cache-Control": "no-store",
	"Content-Type": "text/html; charset=utf-8",
	"Referrer-Policy": "no-referrer",
	"X-Content-Type-Options": "nosniff",
	"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
};

const page = (title: string, body: string, status = 200) =>
	new Response(
		`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font-family:system-ui,sans-serif;max-width:480px;margin:12vh auto;padding:0 16px;color:#111}button{font:inherit;padding:10px 16px;border-radius:8px;border:1px solid #111;background:#111;color:#fff;cursor:pointer}</style></head><body><h1 style="font-size:20px">${title}</h1>${body}</body></html>`,
		{ status, headers },
	);

/**
 * Stops saved-search digest email without a sign-in. A GET only asks for confirmation, because mail scanners and link
 * previews open links and must not unsubscribe anyone; a POST (the button, or a mail client's one-click request) does
 * it. Both need the signed token from the email. An invalid link says so and reveals nothing about any account.
 */
export async function handleDigestUnsubscribe(request: Request): Promise<Response> {
	const url = new URL(request.url);
	const userId = url.searchParams.get("u") ?? "";
	const token = url.searchParams.get("t") ?? "";
	if (!userId || !token || userId.length > 64 || token.length > 128 || !verifyUnsubscribeToken(userId, token))
		return page("This link isn't valid", "<p>Open Discover and turn digest email off there instead.</p>", 400);
	if (request.method === "POST") {
		await unsubscribeFromLink(userId, token);
		return page(
			"You're unsubscribed",
			`<p>${APP_NAME} won't email you saved-search digests or instant alerts any more. Your searches and in-app notices are unchanged. You can turn email back on in Discover.</p>`,
		);
	}
	return page(
		"Stop saved-search emails?",
		`<p>This stops the digest emails for the account that received this message.</p><form method="post"><button type="submit">Stop these emails</button></form>`,
	);
}
