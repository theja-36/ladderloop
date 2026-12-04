/**
 * Browser push for this device (Web Push). The person turns it on in Settings; the browser asks permission; the
 * subscription is sent to the server under their account. Turning it off, or signing out, unsubscribes the browser, so
 * the push service drops it and the server forgets it on the next send.
 */
export const pushSupported = () =>
	typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const keyBytes = (base64url: string) => {
	const raw = atob(
		base64url
			.replaceAll("-", "+")
			.replaceAll("_", "/")
			.padEnd(Math.ceil(base64url.length / 4) * 4, "="),
	);
	return Uint8Array.from(raw, (char) => char.charCodeAt(0));
};

async function registration() {
	if (!pushSupported()) return null;
	return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export async function currentSubscription() {
	return (await (await registration())?.pushManager.getSubscription()) ?? null;
}

export type BrowserSubscription = { endpoint: string; p256dh: string; auth: string };

/** Asks permission and subscribes. Null when the person declined or the browser cannot. */
export async function subscribe(publicKey: string): Promise<BrowserSubscription | null> {
	const reg = await registration();
	if (!reg) return null;
	if ((await Notification.requestPermission()) !== "granted") return null;
	const subscription =
		(await reg.pushManager.getSubscription()) ??
		(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
	const json = subscription.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
	if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return null;
	return { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth };
}

/** Unsubscribes this browser. Returns the endpoint it had, so the server copy can be removed too. */
export async function unsubscribe(): Promise<string | null> {
	const subscription = await currentSubscription();
	if (!subscription) return null;
	const { endpoint } = subscription;
	await subscription.unsubscribe().catch(() => false);
	return endpoint;
}

/** A name the person can recognise in their device list, from the browser itself. */
export function deviceLabel() {
	const agent = navigator.userAgent;
	const browser = /Edg\//.test(agent)
		? "Edge"
		: /Firefox\//.test(agent)
			? "Firefox"
			: /Chrome\//.test(agent)
				? "Chrome"
				: /Safari\//.test(agent)
					? "Safari"
					: "Browser";
	const system = /iPhone|iPad/.test(agent)
		? "iOS"
		: /Android/.test(agent)
			? "Android"
			: /Mac OS X/.test(agent)
				? "Mac"
				: /Windows/.test(agent)
					? "Windows"
					: "";
	return system ? `${browser} on ${system}` : browser;
}
