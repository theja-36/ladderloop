import type { AddressInfo } from "node:net";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { fetchBoard, SourceFetchError } from "./poll";

/**
 * Real HTTP against a local fixture server on 127.0.0.1. Nothing leaves the machine. It stands in for a vendor so the
 * request code (conditional headers, 304, 429 with Retry-After, redirects, size, non-JSON) runs through a real socket.
 */
describe("fetchBoard against a local fixture server", () => {
	let server: Server;
	let base = "";
	const seen: { url: string; headers: IncomingMessage["headers"] }[] = [];
	const body = JSON.stringify({ jobs: [{ id: 1 }] });

	beforeAll(async () => {
		server = createServer((req: IncomingMessage, res: ServerResponse) => {
			seen.push({ url: req.url ?? "", headers: req.headers });
			const send = (status: number, headers: Record<string, string>, text = "") => {
				res.writeHead(status, headers);
				res.end(text);
			};
			if (req.url === "/ok") {
				if (req.headers["if-none-match"] === '"v1"') return send(304, { etag: '"v1"' });
				return send(
					200,
					{ "content-type": "application/json", etag: '"v1"', "last-modified": "Wed, 18 Nov 2026 10:00:00 GMT" },
					body,
				);
			}
			if (req.url === "/modified-since") {
				if (req.headers["if-modified-since"]) return send(304, {});
				return send(
					200,
					{ "content-type": "application/json", "last-modified": "Wed, 18 Nov 2026 10:00:00 GMT" },
					body,
				);
			}
			if (req.url === "/limited") return send(429, { "retry-after": "120" });
			if (req.url === "/down") return send(503, {});
			if (req.url === "/gone") return send(404, {});
			if (req.url === "/redirect") return send(302, { location: "/ok" });
			if (req.url === "/post") {
				let text = "";
				req.on("data", (chunk) => (text += chunk));
				req.on("end", () =>
					send(
						200,
						{ "content-type": "application/json" },
						JSON.stringify({ method: req.method, body: JSON.parse(text) }),
					),
				);
				return;
			}
			if (req.url === "/xml")
				return send(
					200,
					{ "content-type": "text/xml" },
					'<?xml version="1.0"?><jobs><job id="1">A &amp; B</job></jobs>',
				);
			if (req.url === "/xml-doctype")
				return send(200, { "content-type": "text/xml" }, '<!DOCTYPE x [<!ENTITY a "aaaa">]><jobs>&a;</jobs>');
			if (req.url === "/html") return send(200, { "content-type": "text/html" }, "<html>blocked</html>");
			if (req.url === "/huge-declared") return send(200, { "content-length": String(6 * 1024 * 1024) }, "x");
			send(404, {});
		});
		await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
		base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	});
	afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

	const now = new Date("2026-11-19T09:00:00Z");

	it("reads a body and returns its validators", async () => {
		const result = await fetchBoard(`${base}/ok`, fetch, now);
		expect(result).toMatchObject({
			kind: "ok",
			status: 200,
			etag: '"v1"',
			lastModified: "Wed, 18 Nov 2026 10:00:00 GMT",
		});
		expect(result.kind === "ok" && result.json).toEqual({ jobs: [{ id: 1 }] });
	});
	it("sends If-None-Match and treats 304 as unchanged with no body", async () => {
		const result = await fetchBoard(`${base}/ok`, fetch, now, {}, { etag: '"v1"' });
		expect(result).toEqual({ kind: "not-modified", status: 304, bytes: 0 });
		expect(seen.at(-1)?.headers["if-none-match"]).toBe('"v1"');
	});
	it("falls back to If-Modified-Since when only that validator is known", async () => {
		const result = await fetchBoard(
			`${base}/modified-since`,
			fetch,
			now,
			{},
			{ lastModified: "Wed, 18 Nov 2026 10:00:00 GMT" },
		);
		expect(result.kind).toBe("not-modified");
	});
	it("identifies itself plainly and sends nothing about a person", async () => {
		await fetchBoard(`${base}/ok`, fetch, now);
		const headers = seen.at(-1)?.headers ?? {};
		expect(headers["user-agent"]).toBe("lol-job-discovery/1.0");
		expect(headers.cookie).toBeUndefined();
		expect(headers.authorization).toBeUndefined();
	});
	it("reads Retry-After from a 429 and 503", async () => {
		await expect(fetchBoard(`${base}/limited`, fetch, now)).rejects.toMatchObject({
			retryAfterSeconds: 120,
			httpStatus: 429,
		});
		await expect(fetchBoard(`${base}/down`, fetch, now)).rejects.toMatchObject({
			retryAfterSeconds: null,
			httpStatus: 503,
		});
	});
	it("fails on other statuses, a redirect, a non-JSON body and an oversized declared length", async () => {
		await expect(fetchBoard(`${base}/gone`, fetch, now)).rejects.toMatchObject({ httpStatus: 404 });
		await expect(fetchBoard(`${base}/redirect`, fetch, now)).rejects.toBeDefined();
		await expect(fetchBoard(`${base}/html`, fetch, now)).rejects.toBeInstanceOf(SourceFetchError);
		await expect(fetchBoard(`${base}/huge-declared`, fetch, now)).rejects.toMatchObject({
			message: "Response too large",
		});
	});
	it("reads an XML feed as an element tree, asks for XML, and refuses a document type declaration", async () => {
		const result = await fetchBoard(`${base}/xml`, fetch, now, {}, {}, "xml");
		expect(result.kind === "ok" && result.json).toMatchObject({
			name: "jobs",
			children: [{ name: "job", attributes: { id: "1" }, text: "A & B" }],
		});
		expect(seen.at(-1)?.headers.accept).toBe("application/xml, text/xml");
		await expect(fetchBoard(`${base}/xml-doctype`, fetch, now, {}, {}, "xml")).rejects.toMatchObject({
			code: "not-xml",
		});
		await expect(fetchBoard(`${base}/xml`, fetch, now)).rejects.toMatchObject({ code: "not-json" });
	});
	it("sends a JSON body with POST, without conditional headers, when a body is given", async () => {
		const result = await fetchBoard(`${base}/post`, fetch, now, {}, { etag: '"v1"' }, "json", { keywords: "nurse" });
		expect(result.kind === "ok" && result.json).toEqual({ method: "POST", body: { keywords: "nurse" } });
		expect(seen.at(-1)?.headers["content-type"]).toBe("application/json");
		expect(seen.at(-1)?.headers["if-none-match"]).toBeUndefined();
	});
});
