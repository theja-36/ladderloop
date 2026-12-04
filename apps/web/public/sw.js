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

// Groundwork for notifications. lol asks for no permission and sends nothing yet. The words are fixed here, so a push
// message can never put a name, an employer or other record text on a lock screen.
self.addEventListener("push", (event) => {
	event.waitUntil(
		self.registration.showNotification("LadderLoop", {
			body: "Something in your job search needs a look.",
			icon: "/pwa-192x192.png",
			data: { path: pathIn(event.data) },
		}),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	event.waitUntil(self.clients.openWindow(event.notification.data?.path ?? "/dashboard"));
});

/** A path inside the signed-in app, and nothing else. */
function pathIn(data) {
	try {
		const { path } = data.json();
		if (/^\/dashboard(\/[A-Za-z0-9_-]+)*$/.test(path)) return path;
	} catch {
		// No message, or one that isn't JSON.
	}
	return "/dashboard";
}
