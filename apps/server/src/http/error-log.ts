import { ORPCError } from "@orpc/server";

const SAFE_REQUEST_ID = /^[\w:.-]{1,128}$/;

/**
 * The hosting platform's own request ID. Read only on the platform that sets the header; anywhere else the header
 * is whatever the caller sent, so it's left out.
 */
export function platformRequestId(headers: Headers | undefined) {
	const header = process.env.CLOUDFLARE === "1" ? "cf-ray" : process.env.VERCEL === "1" ? "x-vercel-id" : undefined;
	const value = header ? headers?.get(header) : undefined;
	return value && SAFE_REQUEST_ID.test(value) ? value : undefined;
}

// "at fn (location)" or "at location", where the location ends in ":line:column" or is "index N" (Promise.all).
// A line of a message that merely starts with "at " does not pass. Locations may be percent-encoded (ESM prints
// `file:///srv/my%20app/…`), and an absolute path (`/…`, `file://…`, `C:\…`) may contain spaces, as an install directory
// can; a relative location with spaces is still rejected, so message text like "at some value:1:2" stays out.
const LOCATION = String.raw`(?:(?:file:\/\/|\/|[A-Za-z]:[\\/])[\w./\\:<>@+~% -]*?|[\w./\\:<>@+~%-]+):\d+:\d+`;
const STACK_FRAME = new RegExp(
	String.raw`^at (?:(?:async |new )?[\w.$<>[\] ]+ \((?:${LOCATION}|index \d+)\)|${LOCATION})$`,
);

// V8 starts a stack with "<name>: <message>"; the message can hold SQL parameters or submitted text. Frames only.
function stackFrames(error: Error) {
	const stack = typeof error.stack === "string" ? error.stack : "";
	const messageEnd = error.message ? stack.indexOf(error.message) : -1;
	const frames = (messageEnd === -1 ? stack : stack.slice(messageEnd + error.message.length))
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => STACK_FRAME.test(line))
		.slice(0, 8);
	return frames.length > 0 ? frames : undefined;
}

/**
 * What an API failure may say in a server log: never its message, data or cause. Validation errors carry the
 * submitted input, and driver errors carry SQL parameters or addresses with credentials.
 */
export function describeError(error: unknown) {
	if (error instanceof ORPCError) return { code: error.code };
	if (!(error instanceof Error)) return { code: "INTERNAL_SERVER_ERROR", errorName: "Unknown" };
	const stack = stackFrames(error);
	return { code: "INTERNAL_SERVER_ERROR", errorName: error.name, ...(stack ? { stack } : {}) };
}
