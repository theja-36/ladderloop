import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({
	valid: new Set<string>(),
	unsubscribed: [] as string[],
}));
vi.mock("@reactive-resume/api/features/listings/digest-email", () => ({
	verifyUnsubscribeToken: (userId: string, token: string) => mocks.valid.has(`${userId}:${token}`),
	unsubscribeFromLink: async (userId: string) => {
		mocks.unsubscribed.push(userId);
		return true;
	},
}));

import { handleDigestUnsubscribe } from "./digest-unsubscribe";

const request = (method: string, query: string) =>
	handleDigestUnsubscribe(new Request(`http://localhost/api/digest/unsubscribe${query}`, { method }));

describe("digest unsubscribe link", () => {
	beforeEach(() => {
		mocks.valid = new Set(["alice:good"]);
		mocks.unsubscribed = [];
	});

	it("only asks for confirmation on GET, so a mail scanner opening the link unsubscribes no one", async () => {
		const response = await request("GET", "?u=alice&t=good");
		expect(response.status).toBe(200);
		expect(await response.text()).toContain("Stop these emails");
		expect(mocks.unsubscribed).toEqual([]);
	});

	it("unsubscribes on POST with a valid token, including a mail client's one-click request", async () => {
		const response = await request("POST", "?u=alice&t=good");
		expect(response.status).toBe(200);
		expect(await response.text()).toContain("unsubscribed");
		expect(mocks.unsubscribed).toEqual(["alice"]);
	});

	it.each([
		["a forged token", "?u=alice&t=bad"],
		["another account's id", "?u=bob&t=good"],
		["no token", "?u=alice"],
		["no parameters", ""],
		["an oversized id", `?u=${"a".repeat(100)}&t=good`],
	])("refuses %s, changes nothing and says nothing about accounts", async (_name, query) => {
		for (const method of ["GET", "POST"]) {
			const response = await request(method, query);
			expect(response.status).toBe(400);
			expect(await response.text()).toContain("isn't valid");
		}
		expect(mocks.unsubscribed).toEqual([]);
	});

	it("is not cached and is sent with a locked-down policy", async () => {
		const response = await request("GET", "?u=alice&t=good");
		expect(response.headers.get("cache-control")).toBe("no-store");
		expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
		expect(response.headers.get("referrer-policy")).toBe("no-referrer");
	});
});
