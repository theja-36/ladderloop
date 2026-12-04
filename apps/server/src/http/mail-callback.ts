import { finishConnection } from "@reactive-resume/api/features/mail/connection";
import { auth } from "@reactive-resume/auth/config";

/**
 * Google's return from the Gmail consent screen (D-086). The one-time state must belong to the person signed in on
 * this browser; anything else connects nothing. The browser always lands back inside the app.
 */
export async function handleMailCallback(request: Request): Promise<Response> {
	const url = new URL(request.url);
	const state = url.searchParams.get("state") ?? "";
	const code = url.searchParams.get("code") ?? "";
	const back = (path: string, outcome: "connected" | "failed") => {
		const target = new URL(path, url.origin);
		target.searchParams.set("mail", outcome);
		return new Response(null, {
			status: 303,
			headers: {
				location: `${target.pathname}${target.search}`,
				"Cache-Control": "no-store",
				"Referrer-Policy": "no-referrer",
			},
		});
	};
	if (!state || state.length > 64 || !code || code.length > 2048) return back("/dashboard/autopilot", "failed");
	const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
	const result = await finishConnection({ state, code, sessionUserId: session?.user.id ?? null });
	return back(result.returnTo, result.ok ? "connected" : "failed");
}
