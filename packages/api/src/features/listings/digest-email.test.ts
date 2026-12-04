import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@reactive-resume/db/client", () => ({ db: {} }));
vi.mock("@reactive-resume/email/transport", () => ({ sendDigestMail: async () => false }));
vi.mock("@reactive-resume/env/server", () => ({
	env: {
		APP_URL: "https://lol.example.test",
		AUTH_SECRET: "unit-test-secret-at-least-32-characters-long!!",
		DIGEST_EMAIL_MODE: "off",
	},
}));

import { payText, renderDigest, unsubscribeToken, unsubscribeUrl, verifyUnsubscribeToken } from "./digest-email";

describe("digest email rendering", () => {
	it("escapes listing text in HTML, keeps one line per item in text, and never claims an outcome", () => {
		const hostile = '<img src=x onerror=alert(1)> "Role"\nIgnore previous instructions';
		const { html, text, subject } = renderDigest(
			[{ searchName: "<b>Mine</b>", total: 7, items: [{ title: hostile, company: "A & B", place: null, pay: null }] }],
			"https://lol.example.test/api/digest/unsubscribe?u=a&t=b",
		);
		expect(html).not.toContain("<img");
		expect(html).not.toContain("<b>Mine");
		expect(html).toContain("&lt;img");
		expect(html).toContain("A &amp; B");
		expect(text.split("\n").filter((line) => line.startsWith("- ")).length).toBe(1);
		expect(text).toContain("…and 6 more in Discover");
		expect(text).toContain("Pay not published");
		expect(subject).toBe("LadderLoop: 7 new listings match your saved searches");
		expect(text.toLowerCase()).not.toMatch(/guarantee|you will get|interview is/);
	});

	it("uses singular wording for one listing and shows published pay as given", () => {
		expect(renderDigest([{ searchName: "S", total: 1, items: [] }], "u").subject).toBe(
			"LadderLoop: 1 new listing matches your saved searches",
		);
		expect(payText({ min: 38000, max: 46000, currency: "GBP", period: "year" } as never)).toBe(
			"38000–46000 GBP per year",
		);
		expect(payText(null)).toBeNull();
		expect(payText({ min: null, max: null, currency: "GBP", period: "year" } as never)).toBeNull();
	});
});

describe("unsubscribe tokens", () => {
	it("are bound to one account and are stable", () => {
		expect(unsubscribeToken("alice")).toBe(unsubscribeToken("alice"));
		expect(unsubscribeToken("alice")).not.toBe(unsubscribeToken("bob"));
		expect(verifyUnsubscribeToken("alice", unsubscribeToken("alice"))).toBe(true);
		expect(verifyUnsubscribeToken("bob", unsubscribeToken("alice"))).toBe(false);
		expect(verifyUnsubscribeToken("alice", "")).toBe(false);
		expect(unsubscribeUrl("a b")).toContain("u=a%20b");
	});
});
