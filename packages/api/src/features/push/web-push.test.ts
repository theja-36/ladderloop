import { createDecipheriv, createECDH, createPublicKey, createVerify, hkdfSync, randomBytes } from "node:crypto";
import { describe, expect, it } from "vite-plus/test";
import { isPushServiceEndpoint } from "./router";
import { encryptPayload, generateVapidKeys, sendWebPush, vapidAuthorization } from "./web-push";

const hkdf = (salt: Buffer, ikm: Buffer, info: string | Buffer, length: number) =>
	Buffer.from(hkdfSync("sha256", ikm, salt, typeof info === "string" ? Buffer.from(info) : info, length));

/** A browser's side of RFC 8291: decrypts what the server sent with the browser's own keys. */
function decryptAsBrowser(body: Buffer, browser: ReturnType<typeof createECDH>, auth: Buffer) {
	const salt = body.subarray(0, 16);
	const idLength = body[20] ?? 0;
	const serverPublic = body.subarray(21, 21 + idLength);
	const sealed = body.subarray(21 + idLength);
	const shared = browser.computeSecret(serverPublic);
	const ikm = hkdf(
		auth,
		shared,
		Buffer.concat([Buffer.from("WebPush: info\0"), browser.getPublicKey(), serverPublic]),
		32,
	);
	const cek = hkdf(salt, ikm, "Content-Encoding: aes128gcm\0", 16);
	const nonce = hkdf(salt, ikm, "Content-Encoding: nonce\0", 12);
	const decipher = createDecipheriv("aes-128-gcm", cek, nonce);
	decipher.setAuthTag(sealed.subarray(sealed.length - 16));
	const plain = Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]);
	expect(plain.at(-1)).toBe(2);
	return plain.subarray(0, plain.length - 1).toString("utf8");
}

describe("web push", () => {
	it("encrypts a message only the subscribed browser can read", () => {
		const browser = createECDH("prime256v1");
		browser.generateKeys();
		const auth = randomBytes(16);
		const target = { p256dh: browser.getPublicKey().toString("base64url"), auth: auth.toString("base64url") };
		const body = encryptPayload(target, Buffer.from('{"kind":"reply","url":"/dashboard/applications"}'));
		expect(decryptAsBrowser(body, browser, auth)).toBe('{"kind":"reply","url":"/dashboard/applications"}');
		const other = createECDH("prime256v1");
		other.generateKeys();
		expect(() => decryptAsBrowser(body, other, auth)).toThrow();
	});

	it("signs a VAPID token the push service can check with the public key", () => {
		const keys = { ...generateVapidKeys(), subject: "mailto:ops@example.test" };
		const header = vapidAuthorization(
			"https://fcm.googleapis.com/fcm/send/abc",
			keys,
			new Date("2026-12-04T10:00:00Z"),
		);
		const match = /^vapid t=([^,]+), k=(.+)$/.exec(header);
		expect(match?.[2]).toBe(keys.publicKey);
		const [head, claims, signature] = (match?.[1] ?? "").split(".");
		expect(JSON.parse(Buffer.from(claims ?? "", "base64url").toString())).toMatchObject({
			aud: "https://fcm.googleapis.com",
			sub: "mailto:ops@example.test",
		});
		const point = Buffer.from(keys.publicKey, "base64url");
		const publicKey = createPublicKey({
			key: {
				kty: "EC",
				crv: "P-256",
				x: point.subarray(1, 33).toString("base64url"),
				y: point.subarray(33, 65).toString("base64url"),
			},
			format: "jwk",
		});
		const verify = createVerify("SHA256");
		verify.update(`${head}.${claims}`);
		expect(
			verify.verify({ key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature ?? "", "base64url")),
		).toBe(true);
	});

	it("accepts only the browsers' own push services as endpoints", () => {
		expect(isPushServiceEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
		expect(isPushServiceEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
		expect(isPushServiceEndpoint("https://web.push.apple.com/QABC")).toBe(true);
		expect(isPushServiceEndpoint("https://wns2-par02p.notify.windows.com/w/?token=x")).toBe(true);
		expect(isPushServiceEndpoint("http://fcm.googleapis.com/x")).toBe(false);
		expect(isPushServiceEndpoint("https://fcm.googleapis.com.evil.test/x")).toBe(false);
		expect(isPushServiceEndpoint("https://169.254.169.254/latest")).toBe(false);
		expect(isPushServiceEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
	});

	it("reports a subscription the push service no longer knows as gone", async () => {
		const browser = createECDH("prime256v1");
		browser.generateKeys();
		const target = {
			endpoint: "https://fcm.googleapis.com/fcm/send/abc",
			p256dh: browser.getPublicKey().toString("base64url"),
			auth: randomBytes(16).toString("base64url"),
		};
		const keys = { ...generateVapidKeys(), subject: "mailto:ops@example.test" };
		const gone = (async () => new Response(null, { status: 410 })) as unknown as typeof fetch;
		const ok = (async () => new Response(null, { status: 201 })) as unknown as typeof fetch;
		expect(await sendWebPush(target, { kind: "matches" }, keys, gone)).toBe("gone");
		expect(await sendWebPush(target, { kind: "matches" }, keys, ok)).toBe("sent");
	});
});
