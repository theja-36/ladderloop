import ReactDOM from "react-dom/client";
import { ErrorNotice } from "./error-screen";
import { getLocale, loadLocale } from "@/libs/locale";

/** Without a catalog nothing can be translated, so this says it in English rather than show message ids. */
function plainNotice() {
	const notice = document.createElement("div");
	notice.className =
		"mx-auto flex h-svh max-w-md flex-col items-center justify-center gap-y-4 px-4 text-center font-ui text-ink";
	const logo = document.createElement("img");
	logo.src = "/icon/light.svg";
	logo.alt = "";
	logo.width = 40;
	logo.height = 40;
	logo.className = "size-10 -rotate-6";
	const message = document.createElement("p");
	message.className = "t-body text-ink-2";
	message.textContent = "This page didn't load. Reload to try again.";
	const button = document.createElement("button");
	button.type = "button";
	button.className = "font-medium text-accent-text underline underline-offset-4";
	button.textContent = "Reload";
	button.addEventListener("click", () => window.location.reload());
	notice.append(logo, message, button);
	return notice;
}

/**
 * The session and feature flags load before React mounts. When that fails (a rate limit, a server error, no network)
 * there is no router to show an error, and the HTML loader would otherwise spin for good.
 */
export async function showStartupError(rootElement: HTMLElement, error: unknown) {
	// The server's prerendered homepage is already readable, and its links load pages afresh.
	if (rootElement.hasChildNodes()) {
		console.error(error);
		return;
	}

	try {
		await loadLocale(getLocale());
	} catch {
		console.error(error);
		rootElement.replaceChildren(plainNotice());
		return;
	}

	ReactDOM.createRoot(rootElement).render(<ErrorNotice error={error} />);
}
