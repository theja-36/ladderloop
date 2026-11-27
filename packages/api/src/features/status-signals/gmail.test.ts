import { describe, expect, it, vi } from "vite-plus/test";
import { GMAIL_QUERY, GMAIL_SCOPE, GmailError, readGmailCandidates } from "./gmail";

const raw = btoa("From: p@northwind.test\r\nSubject: Interview\r\n\r\nWe would like to invite you to an interview.")
	.replaceAll("+", "-")
	.replaceAll("/", "_");

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
	new Response(JSON.stringify(body), { status, headers });

describe("the switched-off Gmail reader, against fixtures", () => {
	it("asks for the one read scope and a narrow, recent search", () => {
		expect(GMAIL_SCOPE).toMatch(/gmail\.readonly$/);
		expect(GMAIL_QUERY).toContain("newer_than:30d");
	});

	it("only reads, and returns text for the same reader as a paste", async () => {
		const fetcher = vi
			.fn()
			.mockResolvedValueOnce(reply({ messages: [{ id: "a" }, { id: "big" }] }))
			.mockResolvedValueOnce(reply({ raw }))
			.mockResolvedValueOnce(reply({ raw, sizeEstimate: 5_000_000 }));
		const found = await readGmailCandidates("synthetic-token", 20_000, fetcher as unknown as typeof fetch);
		expect(found).toHaveLength(1);
		expect(found[0]?.paste).toContain("invite you to an interview");
		for (const [, init] of fetcher.mock.calls) expect((init as RequestInit).method).toBeUndefined();
	});

	it.each([
		[401, "unauthorised"],
		[429, "rate-limited"],
		[500, "unavailable"],
	] as const)("names what went wrong on %s", async (status, reason) => {
		const fetcher = vi.fn().mockResolvedValue(reply({}, status, { "retry-after": "30" }));
		const error = await readGmailCandidates("t", 100, fetcher as unknown as typeof fetch).catch(
			(caught: unknown) => caught,
		);
		expect(error).toBeInstanceOf(GmailError);
		expect((error as GmailError).reason).toBe(reason);
	});
});
