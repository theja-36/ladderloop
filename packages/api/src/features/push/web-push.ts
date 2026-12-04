/**
 * Web Push without a third-party library: message encryption (RFC 8291 with the aes128gcm content coding of RFC 8188)
 * and the VAPID signature (RFC 8292), using Node's own crypto. The payload is encrypted for one browser only; the push
 * service relays bytes it cannot read.
 */
import {
	createCipheriv,
	createECDH,
	createPrivateKey,
	createSign,
	hkdfSync,
	randomBytes,
	type KeyObject,
} from "node:crypto";

const b64u = (value: Buffer | Uint8Array) => Buffer.from(value).toString("base64url");
const fromB64u = (value: string) => Buffer.from(value, "base64url");
const hkdf = (salt: Buffer, ikm: Buffer, info: Buffer, length: number) =>
	Buffer.from(hkdfSync("sha256", ikm, salt, info, length));

export type WebPushTarget = { endpoint: string; p256dh: string; auth: string };

/** Encrypts `plaintext` for one subscription. Returns the request body (header + ciphertext). */
export function encryptPayload(
	target: Pick<WebPushTarget, "p256dh" | "auth">,
	plaintext: Uint8Array,
	options: { salt?: Buffer; serverKeys?: ReturnType<typeof createECDH> } = {},
): Buffer {
	const clientPublic = fromB64u(target.p256dh);
	const authSecret = fromB64u(target.auth);
	const server = options.serverKeys ?? createECDH("prime256v1");
	if (!options.serverKeys) server.generateKeys();
	const serverPublic = server.getPublicKey();
	const shared = server.computeSecret(clientPublic);

	// RFC 8291 §3.4: the input keying material binds both public keys and the browser's auth secret.
	const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), clientPublic, serverPublic]);
	const ikm = hkdf(authSecret, shared, keyInfo, 32);
	const salt = options.salt ?? randomBytes(16);
	const cek = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
	const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);

	// One record: the plaintext, then the 0x02 delimiter that marks the last record (RFC 8188 §2).
	const cipher = createCipheriv("aes-128-gcm", cek, nonce);
	const body = Buffer.concat([
		cipher.update(Buffer.concat([Buffer.from(plaintext), Buffer.from([2])])),
		cipher.final(),
	]);
	const tag = cipher.getAuthTag();

	const recordSize = Buffer.alloc(4);
	recordSize.writeUInt32BE(4096);
	return Buffer.concat([salt, recordSize, Buffer.from([serverPublic.length]), serverPublic, body, tag]);
}

/** A VAPID key pair as base64url strings: the raw public point and the private scalar. */
export function generateVapidKeys() {
	const ecdh = createECDH("prime256v1");
	ecdh.generateKeys();
	return { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(ecdh.getPrivateKey()) };
}

function privateKeyObject(publicKey: string, privateKey: string): KeyObject {
	const point = fromB64u(publicKey);
	return createPrivateKey({
		key: {
			kty: "EC",
			crv: "P-256",
			d: privateKey,
			x: b64u(point.subarray(1, 33)),
			y: b64u(point.subarray(33, 65)),
		},
		format: "jwk",
	});
}

/** The Authorization header for one push service origin (RFC 8292). Valid for 12 hours. */
export function vapidAuthorization(
	endpoint: string,
	keys: { publicKey: string; privateKey: string; subject: string },
	now = new Date(),
): string {
	const audience = new URL(endpoint).origin;
	const header = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
	const claims = b64u(
		Buffer.from(
			JSON.stringify({ aud: audience, exp: Math.floor(now.getTime() / 1000) + 12 * 3600, sub: keys.subject }),
		),
	);
	const signer = createSign("SHA256");
	signer.update(`${header}.${claims}`);
	const signature = signer.sign({ key: privateKeyObject(keys.publicKey, keys.privateKey), dsaEncoding: "ieee-p1363" });
	return `vapid t=${header}.${claims}.${b64u(signature)}, k=${keys.publicKey}`;
}

export type WebPushResult = "sent" | "gone" | "failed";

/** Sends one encrypted message. `gone` means the subscription no longer exists and should be deleted. */
export async function sendWebPush(
	target: WebPushTarget,
	payload: unknown,
	keys: { publicKey: string; privateKey: string; subject: string },
	fetcher: typeof fetch = fetch,
	now = new Date(),
): Promise<WebPushResult> {
	let url: URL;
	try {
		url = new URL(target.endpoint);
	} catch {
		return "gone";
	}
	if (url.protocol !== "https:") return "gone";
	const response = await fetcher(url, {
		method: "POST",
		headers: {
			authorization: vapidAuthorization(target.endpoint, keys, now),
			"content-encoding": "aes128gcm",
			"content-type": "application/octet-stream",
			ttl: "86400",
			urgency: "normal",
		},
		body: new Uint8Array(encryptPayload(target, Buffer.from(JSON.stringify(payload), "utf8"))),
		redirect: "error",
		signal: AbortSignal.timeout(10_000),
	}).catch(() => null);
	if (!response) return "failed";
	if (response.status === 404 || response.status === 410) return "gone";
	return response.ok ? "sent" : "failed";
}
