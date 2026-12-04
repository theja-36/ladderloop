// lol's service worker. It keeps one page for when there is no connection, and nothing else: no account data, no app
// pages, no API answers are ever stored by it. See docs/product-v4/installable-app.md.
const CACHE = "lol-offline-v2";
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request(OFFLINE, { cache: "reload" }))));
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)))),
	);
});

self.addEventListener("fetch", (event) => {
	const { request } = event;
	// Only page loads. Everything else, including every API call and file, goes to the network untouched.
	if (request.method !== "GET" || request.mode !== "navigate") return;
	if (/^\/(api|mcp|uploads)(\/|$)/.test(new URL(request.url).pathname)) return;
	event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE)) ?? Response.error()));
});

// Notifications the person turned on in Settings. A message carries only a kind, a count and a link; the words are fixed
// here, so a push can never put a name, an employer or other record text on a lock screen.
const WORDS = {
	matches: (count) => [
		"New matches",
		count === 1 ? "1 new job matches your search." : `${count} new jobs match your searches.`,
	],
	autopilot: (count) => [
		"Ready for you",
		count === 1 ? "1 application is ready for your review." : `${count} applications are ready for your review.`,
	],
	reply: () => ["An employer replied", "Open the app to read it."],
	followup: () => ["Follow-up sent", "One polite follow-up was sent, as you allowed."],
};

self.addEventListener("push", (event) => {
	const message = readMessage(event.data);
	const [title, body] = (WORDS[message.kind] ?? (() => ["LadderLoop", "Something in your job search needs a look."]))(
		message.count,
	);
	event.waitUntil(
		self.registration.showNotification(title, {
			body,
			icon: "/pwa-192x192.png",
			tag: message.kind,
			data: { path: message.path },
		}),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	event.waitUntil(self.clients.openWindow(event.notification.data?.path ?? "/dashboard"));
});

/** The kind, a whole count and a path inside the signed-in app, and nothing else. */
function readMessage(data) {
	const message = { kind: "", count: 1, path: "/dashboard" };
	try {
		const parsed = data.json();
		if (typeof parsed.kind === "string") message.kind = parsed.kind;
		if (Number.isInteger(parsed.count) && parsed.count > 0 && parsed.count < 1000) message.count = parsed.count;
		const path = parsed.url ?? parsed.path;
		if (/^\/dashboard(\/[A-Za-z0-9_-]+)*$/.test(path)) message.path = path;
	} catch {
		// No message, or one that isn't JSON.
	}
	return message;
}
