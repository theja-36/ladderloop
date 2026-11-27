// @vitest-environment happy-dom
import type { CoverLetter } from "@reactive-resume/schema/cover-letter/data";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ORPCError } from "@orpc/client";
import { copyCoverLetterStyle } from "@reactive-resume/resume/cover-letter";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { setAccountScope } from "@/libs/auth/account-scope";

// Reopening a letter after the page was left while a save was on its way (docs/backlog.md B-3.5, D-028). The server
// can have stored what this editor sent before the editor heard back; the reopened page must then see its own save,
// not "this letter changed in another tab", and must still refuse a real edit from another tab. Timing is controlled:
// the "page" is left by loading the server's copy while the save's response is still pending.

const mocks = vi.hoisted(() => ({ update: vi.fn() }));
vi.mock("@/libs/orpc/client", () => ({
	client: { coverLetters: { update: mocks.update } },
	streamClient: { coverLetters: { draft: vi.fn() } },
}));
const { useLetterEditorStore } = await import("./store");
const store = () => useLetterEditorStore.getState();

const base: CoverLetter = {
	id: "letter",
	name: "Letter",
	recipient: "Hiring team",
	content: "<p>Dear team,</p>",
	greeting: null,
	signOff: null,
	style: copyCoverLetterStyle(defaultResumeData),
	layout: "freeform",
	recipientName: "",
	recipientCompany: "",
	letterDate: null,
	sourceResumeId: null,
	sourceApplicationId: null,
	senderLinked: false,
	designLinked: false,
	isLocked: false,
	revision: 1,
	lastSessionId: null,
	createdAt: new Date(),
	updatedAt: new Date(),
};
// What the editor emits, and what the server stores after cleaning it (it drops the editor's own attribute).
const typed = (text: string) => `<p data-resume-whitespace="preserve">${text}</p>`;
const stored = (text: string) => `<p>${text}</p>`;

function deferred<T>() {
	let resolve: (value: T) => void = vi.fn();
	let reject: (error: unknown) => void = vi.fn();
	const promise = new Promise<T>((accept, fail) => {
		resolve = accept;
		reject = fail;
	});
	return { promise, resolve, reject };
}

beforeEach(() => {
	vi.resetAllMocks();
	window.localStorage.clear();
	sessionStorage.clear();
	setAccountScope("account-a");
	store().reset();
	store().load(base);
});
afterEach(() => {
	store().reset();
	window.localStorage.clear();
});

/**
 * Type and start the save; the "page" is then left by loading the server's copy while the response is still pending.
 * `leave` ends the abandoned request afterwards, as closing a tab does (module state would otherwise outlive it here).
 */
async function leaveMidSave(text: string, alsoTyped?: string) {
	const never = deferred<CoverLetter>();
	mocks.update.mockReturnValueOnce(never.promise);
	store().edit({ content: typed(text) });
	const sessionId = store().sessionId;
	void store().flush();
	await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
	expect(mocks.update.mock.calls[0]?.[0]).toMatchObject({ expectedRevision: 1, sessionId });
	if (alsoTyped) store().edit({ content: typed(alsoTyped) });
	return {
		sessionId,
		leave: async () => {
			never.reject(new Error("page closed"));
			await new Promise((resolve) => setTimeout(resolve, 0));
		},
	};
}

describe("reopening after leaving mid-save", () => {
	/** The server's copy as another page load would receive it. */
	const server = (over: Partial<CoverLetter>): CoverLetter => ({ ...base, ...over });

	it("recognises its own save that landed, keeps what was typed, and saves on top of it", async () => {
		const { sessionId, leave } = await leaveMidSave("Dear team, I would like to apply.");
		store().load(
			server({ content: stored("Dear team, I would like to apply."), revision: 2, lastSessionId: sessionId }),
		);
		await leave();
		expect(store().status).not.toBe("conflict");
		expect(store().letter?.revision).toBe(2);
		expect(store().letter?.content).toContain("I would like to apply.");
		mocks.update.mockResolvedValue({ ...base, content: stored("Dear team, I would like to apply."), revision: 3 });
		expect(await store().flush()).toBe(true);
		expect(mocks.update.mock.calls.at(-1)?.[0]).toMatchObject({ expectedRevision: 2 });
		expect(store().status).toBe("saved");
	});

	it("keeps text typed after the save began, even though the server only has the earlier text", async () => {
		const { sessionId, leave } = await leaveMidSave("Dear team, first part.", "Dear team, first part and the rest.");
		store().load(server({ content: stored("Dear team, first part."), revision: 2, lastSessionId: sessionId }));
		await leave();
		expect(store().status).not.toBe("conflict");
		expect(store().letter?.content).toContain("and the rest.");
		mocks.update.mockResolvedValue({ ...base, revision: 3 });
		await store().flush();
		expect(mocks.update.mock.calls.at(-1)?.[0]).toMatchObject({ expectedRevision: 2 });
		expect(JSON.stringify(mocks.update.mock.calls.at(-1)?.[0])).toContain("and the rest.");
	});

	it("still reports a real edit from another tab, and keeps this editor's text without saving over it", async () => {
		const { leave } = await leaveMidSave("My version of the letter.");
		store().load(
			server({ content: stored("Someone else's version."), revision: 2, lastSessionId: "another-tab-session" }),
		);
		await leave();
		expect(store().status).toBe("conflict");
		expect(store().letter?.content).toContain("My version of the letter.");
		expect(store().pending).toHaveProperty("content");
		const calls = mocks.update.mock.calls.length;
		expect(await store().flush()).toBe(false);
		expect(mocks.update.mock.calls.length).toBe(calls);
	});

	it("treats a change that is not a session's save (a link or restore) as someone else's", async () => {
		const { leave } = await leaveMidSave("My text.");
		store().load(server({ content: stored("Restored text."), revision: 2, lastSessionId: null }));
		await leave();
		expect(store().status).toBe("conflict");
	});

	it("reports another tab's edit that came after this editor's own save", async () => {
		const { leave } = await leaveMidSave("My text.");
		// This editor's save landed as revision 2, then another tab wrote revision 3.
		store().load(server({ content: stored("Other tab's text."), revision: 3, lastSessionId: "another-tab-session" }));
		await leave();
		expect(store().status).toBe("conflict");
	});

	it("does not take another editor's record for its own, whatever the revision", async () => {
		const { leave } = await leaveMidSave("My text.");
		store().load(server({ content: stored("My text."), revision: 2, lastSessionId: "session-of-a-different-visit" }));
		await leave();
		expect(store().status).toBe("conflict");
	});

	it("opens normally when the save was acknowledged before leaving", async () => {
		mocks.update.mockResolvedValueOnce({
			...base,
			content: stored("Dear team, done."),
			revision: 2,
			lastSessionId: "x",
		});
		store().edit({ content: typed("Dear team, done.") });
		expect(await store().flush()).toBe(true);
		store().load(server({ content: stored("Dear team, done."), revision: 2, lastSessionId: "x" }));
		expect(store().status).toBe("saved");
		expect(store().pending).toEqual({});
	});
});

describe("slow, failed and rapid saves", () => {
	it("keeps the latest text through a slow save, saving the later edit afterwards in order", async () => {
		const slow = deferred<CoverLetter>();
		mocks.update.mockReturnValueOnce(slow.promise).mockImplementationOnce(async (input: { content?: string }) => ({
			...base,
			content: input.content ?? base.content,
			revision: 3,
		}));
		store().edit({ content: typed("one") });
		const saving = store().flush();
		store().edit({ content: typed("one two") });
		store().edit({ content: typed("one two three") });
		expect(store().status).toBe("saving");
		slow.resolve({ ...base, content: stored("one"), revision: 2 });
		expect(await saving).toBe(true);
		expect(mocks.update).toHaveBeenCalledTimes(2);
		expect(mocks.update.mock.calls[1]?.[0]).toMatchObject({ expectedRevision: 2 });
		expect(store().letter?.content).toContain("one two three");
		expect(store().pending).toEqual({});
	});

	it("keeps unsaved text and says so when a save fails, then saves it on retry", async () => {
		mocks.update.mockRejectedValueOnce(new Error("network down"));
		store().edit({ content: typed("keep me") });
		expect(await store().flush()).toBe(false);
		expect(store().status).toBe("error");
		expect(store().pending).toEqual({ content: typed("keep me") });
		mocks.update.mockResolvedValueOnce({ ...base, content: stored("keep me"), revision: 2 });
		expect(await store().flush()).toBe(true);
		expect(store().status).toBe("saved");
		expect(mocks.update.mock.calls[1]?.[0]).toMatchObject({ expectedRevision: 1 });
	});

	it("stops and keeps the edits when the server refuses a stale revision", async () => {
		mocks.update.mockRejectedValueOnce(new ORPCError("CONFLICT"));
		store().edit({ content: typed("mine") });
		expect(await store().flush()).toBe(false);
		expect(store().status).toBe("conflict");
		expect(store().pending).toEqual({ content: typed("mine") });
		store().edit({ content: typed("mine more") });
		expect(store().status).toBe("conflict");
		expect(await store().flush()).toBe(false);
		expect(mocks.update).toHaveBeenCalledTimes(1);
	});

	it("ignores a late response for a letter that was left for another one", async () => {
		const slow = deferred<CoverLetter>();
		mocks.update.mockReturnValueOnce(slow.promise);
		store().edit({ content: typed("first letter text") });
		void store().flush();
		await vi.waitFor(() => expect(mocks.update).toHaveBeenCalled());
		store().load({ ...base, id: "other", name: "Other", content: "<p>Other</p>" });
		slow.resolve({ ...base, content: stored("first letter text"), revision: 2 });
		await Promise.resolve();
		expect(store().letter?.id).toBe("other");
		expect(store().letter?.content).toBe("<p>Other</p>");
		expect(store().status).toBe("saved");
	});
});
