// @vitest-environment happy-dom
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, it, vi } from "vite-plus/test";
import { build } from "esbuild";

it("connects, transfers only bounded posting fields to the selected installation, disconnects and reconnects", async () => {
	const html = await readFile(resolve("capture/popup.html"), "utf8");
	document.body.innerHTML = html.replace(/<script[^>]*>[\s\S]*?<\/script>/g, "");
	const stored: Record<string, unknown> = {};
	const chrome = {
		storage: {
			local: {
				setAccessLevel: vi.fn(),
				get: async () => stored,
				set: async (data: object) => Object.assign(stored, data),
				remove: async (key: string) => {
					delete stored[key];
				},
			},
		},
		tabs: {
			query: async () => [{ id: 74, url: "https://jobs.example.test/role" }],
			create: vi.fn(async (_input: { url: string }) => {}),
		},
		scripting: {
			executeScript: vi.fn(async () => [
				{
					result: {
						url: "https://jobs.example.test/role?token=SECRET",
						role: "Role",
						company: "Co",
						location: "Berlin",
						description: "Posting",
						truncated: false,
						cookies: "PRIVATE",
					},
				},
			]),
		},
	};
	const bundled = await build({
		entryPoints: [resolve("capture/popup.mjs")],
		bundle: true,
		write: false,
		format: "esm",
	});
	const source = bundled.outputFiles[0]?.text;
	if (!source) throw new Error("Missing popup bundle");
	const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
	await new AsyncFunction("chrome", "document", "window", source)(chrome, document, { close: vi.fn() });
	const get = (id: string) => {
		const node = document.getElementById(id);
		if (!node) throw new Error("Missing fixture element");
		return node;
	};
	const connect = async (origin: string) => {
		(get("server") as HTMLInputElement).value = origin;
		get("connect").dispatchEvent(new Event("submit", { cancelable: true }));
		await vi.waitFor(() => expect(stored.installation).toBe(origin));
	};
	await connect("https://resume.example.test");
	get("capture").click();
	await vi.waitFor(() => expect(chrome.tabs.create).toHaveBeenCalledOnce());
	const destinationUrl = chrome.tabs.create.mock.calls[0]?.[0]?.url;
	if (!destinationUrl) throw new Error("Missing capture destination");
	const destination = new URL(destinationUrl);
	expect(destination.origin).toBe("https://resume.example.test");
	expect(decodeURIComponent(destination.hash)).not.toMatch(/SECRET|PRIVATE|cookies|token/);
	expect(chrome.scripting.executeScript).toHaveBeenCalledWith({
		target: { tabId: 74 },
		world: "ISOLATED",
		files: ["content.js"],
	});
	get("disconnect").click();
	await vi.waitFor(() => expect(stored.installation).toBeUndefined());
	await connect("https://second.example.test");
	expect(chrome.storage.local.setAccessLevel).toHaveBeenCalledWith({ accessLevel: "TRUSTED_CONTEXTS" });
});

const sheet = (changes: object = {}) =>
	JSON.stringify({
		format: "lol-fill-sheet",
		version: 1,
		approvedAt: new Date().toISOString(),
		targetUrl: "https://jobs.lever.co/fictional/role/apply",
		employer: "Fictional Tools",
		role: "Engineer",
		fields: [{ selector: 'input[name="name"]', label: "Full name", value: "Maya Chen", source: "profile" }],
		...changes,
	});

async function openFiller(tabUrl: string) {
	const html = await readFile(resolve("capture/popup.html"), "utf8");
	document.body.innerHTML = html.replace(/<script[^>]*>[\s\S]*?<\/script>/g, "");
	const calls: { world?: string; files?: string[]; args?: unknown[] }[] = [];
	const chrome = {
		storage: { local: { setAccessLevel: vi.fn(), get: async () => ({}), set: vi.fn(), remove: vi.fn() } },
		tabs: { query: async () => [{ id: 9, url: tabUrl }], create: vi.fn() },
		scripting: {
			executeScript: vi.fn(async (input: { world?: string; files?: string[]; args?: unknown[] }) => {
				calls.push(input);
				const plan = input.args?.[0] as { dryRun: boolean } | undefined;
				if (!plan) return [{ result: null }];
				const status = plan.dryRun ? "ready" : "filled";
				return [
					{
						result: {
							results: [
								{ index: 0, field: "name", status, detail: "" },
								{ field: "salary", status: "manual", detail: "" },
							],
							submitBlocked: false,
						},
					},
				];
			}),
		},
	};
	const bundled = await build({
		entryPoints: [resolve("capture/popup.mjs")],
		bundle: true,
		write: false,
		format: "esm",
	});
	const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
	await new AsyncFunction("chrome", "document", "window", bundled.outputFiles[0]?.text)(chrome, document, {
		close: vi.fn(),
	});
	const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
	const paste = (text: string) => {
		get<HTMLTextAreaElement>("sheet").value = text;
		get("sheet").dispatchEvent(new Event("input"));
	};
	const said = () => get("fill-status").textContent;
	return { chrome, calls, get, paste, said };
}

it("fills only after a check of the exact reviewed page, with no value sent into the page's own world", async () => {
	const { calls, get, paste, said } = await openFiller("https://jobs.lever.co/fictional/role/apply");
	expect(get<HTMLInputElement>("notify").checked).toBe(false);
	expect(get("apply").hidden).toBe(true);
	paste(sheet());
	get("check").click();
	await vi.waitFor(() => expect(get("apply").hidden).toBe(false));
	expect(said()).toContain("Nothing has been written yet");
	expect(get("plan").textContent).toContain("Maya Chen");
	expect(calls.filter((call) => call.args).map((call) => call.args?.[0])).toEqual([
		expect.objectContaining({ dryRun: true, notify: false, files: [] }),
	]);
	expect(calls.find((call) => call.world === "MAIN")?.args).toBeUndefined();
	get("apply").click();
	await vi.waitFor(() => expect(said()).toContain("Fields filled: 1. Nothing was submitted."));
	expect(calls.filter((call) => call.args).at(-1)?.args?.[0]).toMatchObject({ dryRun: false });
	expect(get<HTMLTextAreaElement>("sheet").value).toBe("");
	expect(get("apply").hidden).toBe(true);
});

it("refuses another address, an old sheet and anything that isn't a sheet, and forgets a check when edited", async () => {
	const elsewhere = await openFiller("https://jobs.lever.co/fictional/other/apply");
	elsewhere.paste(sheet());
	elsewhere.get("check").click();
	await vi.waitFor(() => expect(elsewhere.said()).toContain("isn't the form you reviewed"));
	expect(elsewhere.chrome.scripting.executeScript).not.toHaveBeenCalled();

	const here = await openFiller("https://jobs.lever.co/fictional/role/apply");
	for (const [text, message] of [
		["not json", "isn't a fill sheet"],
		[sheet({ extra: true }), "isn't a fill sheet"],
		[sheet({ approvedAt: new Date(Date.now() - 25 * 3_600_000).toISOString() }), "more than a day old"],
	] as const) {
		here.paste(text);
		here.get("check").click();
		await vi.waitFor(() => expect(here.said()).toContain(message));
	}
	expect(here.chrome.scripting.executeScript).not.toHaveBeenCalled();
	here.paste(sheet());
	here.get("check").click();
	await vi.waitFor(() => expect(here.get("apply").hidden).toBe(false));
	here.get<HTMLInputElement>("notify").dispatchEvent(new Event("change"));
	expect(here.get("apply").hidden).toBe(true);
});

it("asks for no more access than before and never submits or clicks", async () => {
	const manifest = JSON.parse(await readFile(resolve("capture/manifest.json"), "utf8"));
	expect(manifest.permissions).toEqual(["activeTab", "scripting", "storage"]);
	expect(manifest.host_permissions).toBeUndefined();
	expect(manifest.description).toContain("Never submits a form.");
	const source = await readFile(resolve("capture/fill.mjs"), "utf8");
	expect(source).not.toMatch(/\.(?:submit|requestSubmit|click)\s*\(|fetch\(|XMLHttpRequest|storage\./);
});
