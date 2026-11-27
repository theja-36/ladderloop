/** Installing lol as a web app: the service worker, and the browser's offer to install, which arrives only once. */

type InstallPrompt = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };

let offered: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const set = (next: InstallPrompt | null) => {
	offered = next;
	for (const listener of listeners) listener();
};

export const installOffer = {
	subscribe: (listener: () => void) => {
		listeners.add(listener);
		return () => void listeners.delete(listener);
	},
	available: () => offered !== null,
	async accept() {
		const prompt = offered;
		if (!prompt) return;
		set(null);
		await prompt.prompt();
	},
};

export const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches;
export const isAppleTouch = () =>
	/iPad|iPhone|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Called once at start. The worker is registered in built apps only, so development never serves a stale page. */
export function setUpInstall(production: boolean) {
	window.addEventListener("beforeinstallprompt", (event) => {
		event.preventDefault();
		set(event as InstallPrompt);
	});
	window.addEventListener("appinstalled", () => set(null));
	if (production && "serviceWorker" in navigator)
		// Without a worker the app works as before; there's nothing to tell the person.
		void navigator.serviceWorker.register("/sw.js").catch(() => {});
}
