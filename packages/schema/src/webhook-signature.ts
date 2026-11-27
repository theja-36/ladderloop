import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * A generic timestamped HMAC check for webhook bodies: `t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">`. It is a
 * building block for provider adapters whose scheme matches (a provider with its own scheme writes its own check).
 * Constant-time comparison, a freshness window against replay, and the **raw** body: a parsed and re-serialized body
 * would not verify, and must not be trusted.
 */
export function verifyTimestampedHmac(input: {
	rawBody: string;
	header: string | null | undefined;
	secret: string;
	toleranceSeconds?: number;
	now?: number;
}): boolean {
	if (!input.header || !input.secret) return false;
	const parts = Object.fromEntries(
		input.header.split(",").map((part) => {
			const [key, ...value] = part.trim().split("=");
			return [key, value.join("=")];
		}),
	);
	const timestamp = Number(parts.t);
	const signature = parts.v1;
	if (!Number.isInteger(timestamp) || !signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
	const nowSeconds = Math.floor((input.now ?? Date.now()) / 1000);
	if (Math.abs(nowSeconds - timestamp) > (input.toleranceSeconds ?? 300)) return false;
	const expected = createHmac("sha256", input.secret).update(`${timestamp}.${input.rawBody}`).digest();
	const given = Buffer.from(signature, "hex");
	return given.length === expected.length && timingSafeEqual(given, expected);
}

export function signTimestampedHmac(rawBody: string, secret: string, now = Date.now()) {
	const timestamp = Math.floor(now / 1000);
	const signature = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
	return `t=${timestamp},v1=${signature}`;
}
