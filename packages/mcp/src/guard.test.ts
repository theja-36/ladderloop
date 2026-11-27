import type { AssistantPolicy } from "@reactive-resume/schema/assistant-access";
import { describe, expect, it, vi } from "vite-plus/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import z from "zod";
import { DEFAULT_ASSISTANT_POLICY, HIDDEN_EMAIL, HIDDEN_PHONE } from "@reactive-resume/schema/assistant-access";
import { READ_IDEMPOTENT, WRITE_DESTRUCTIVE_EXTERNAL, WRITE_NON_IDEMPOTENT } from "./annotations";
import { guardServer, redactContact, refusal } from "./guard";

const person = { email: "sam@example.com", phone: "+44 20 7946 0000", note: "Write to sam@example.com today" };

async function connect(policy: Partial<AssistantPolicy> = {}) {
	const ran = vi.fn();
	const record = vi.fn();
	const load = vi.fn(async () => ({ ...DEFAULT_ASSISTANT_POLICY, ...policy }));
	const server = new McpServer({ name: "guard-test", version: "1" });
	guardServer(server, { policy: load, record });
	const reply = async (args: unknown) => {
		ran(args);
		return { content: [{ type: "text" as const, text: JSON.stringify(person) }], structuredContent: person };
	};
	const output = { email: z.email(), phone: z.string(), note: z.string() };
	server.registerTool("read_person", { inputSchema: {}, outputSchema: output, annotations: READ_IDEMPOTENT }, reply);
	server.registerTool("add_note", { inputSchema: { text: z.string() }, annotations: WRITE_NON_IDEMPOTENT }, reply);
	server.registerTool("publish", { inputSchema: {}, annotations: WRITE_DESTRUCTIVE_EXTERNAL }, reply);
	server.registerTool("undeclared", { inputSchema: {} }, reply);
	server.registerTool("download_resume_pdf", { inputSchema: {}, annotations: READ_IDEMPOTENT }, reply);
	server.registerResource("resume", new ResourceTemplate("resume://{id}", { list: undefined }), {}, async (uri) => ({
		contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(person) }],
	}));
	server.registerPrompt("review", {}, async () => ({
		messages: [{ role: "user" as const, content: { type: "text" as const, text: person.note } }],
	}));
	const client = new Client({ name: "guard-client", version: "1" });
	const [near, far] = InMemoryTransport.createLinkedPair();
	await server.connect(far);
	await client.connect(near);
	const call = (name: string, args: Record<string, unknown> = {}) => client.callTool({ name, arguments: args });
	return { client, call, ran, record, load };
}

describe("assistant guard", () => {
	it("by default reads and adds, and refuses anything that changes, deletes or leaves the account", async () => {
		const { call, ran, record, load } = await connect();
		expect(load).not.toHaveBeenCalled();
		expect((await call("read_person")).isError).toBeFalsy();
		expect((await call("add_note", { text: "hello" })).isError).toBeFalsy();
		for (const name of ["publish", "undeclared"]) {
			const refused = await call(name);
			expect(refused.isError).toBe(true);
			expect(JSON.stringify(refused.content)).toContain("Assistant access");
		}
		expect(ran).toHaveBeenCalledTimes(2);
		expect(load).toHaveBeenCalledTimes(1);
		expect(record.mock.calls.map(([entry]) => entry)).toEqual([
			{ name: "read_person", category: "read", outcome: "ok" },
			{ name: "add_note", category: "write", outcome: "ok" },
			{ name: "publish", category: "external", outcome: "refused" },
			{ name: "undeclared", category: "external", outcome: "refused" },
		]);
		// The log never carries what was sent.
		expect(JSON.stringify(record.mock.calls)).not.toContain("hello");
	});

	it("hides contact details in tool, resource and prompt results, and keeps them valid", async () => {
		const { client, call } = await connect();
		const result = await call("read_person");
		expect(result.structuredContent).toEqual({
			email: HIDDEN_EMAIL,
			phone: HIDDEN_PHONE,
			note: `Write to ${HIDDEN_EMAIL} today`,
		});
		const resource = await client.readResource({ uri: "resume://abc" });
		const prompt = await client.getPrompt({ name: "review" });
		for (const value of [result, resource, prompt]) {
			expect(JSON.stringify(value)).not.toContain("sam@example.com");
			expect(JSON.stringify(value)).not.toContain("7946");
		}
		expect(resource.contents[0]?.uri).toBe("resume://abc");
	});

	it("won't write a placeholder over a real value, or hand out a file", async () => {
		const { call, ran } = await connect();
		expect((await call("add_note", { text: `email ${HIDDEN_EMAIL}` })).isError).toBe(true);
		expect((await call("download_resume_pdf")).isError).toBe(true);
		expect(ran).not.toHaveBeenCalled();
	});

	it("shows contact details and files once the owner allows it", async () => {
		const { call } = await connect({ hideContact: false });
		expect((await call("read_person")).structuredContent).toEqual(person);
		expect((await call("download_resume_pdf")).isError).toBeFalsy();
	});

	it("approves single tools, and blocking wins over approval", async () => {
		const { call } = await connect({ allowedTools: ["publish"], blockedTools: ["read_person"] });
		expect((await call("publish")).isError).toBeFalsy();
		expect((await call("read_person")).isError).toBe(true);
		expect(
			refusal(
				"publish",
				WRITE_DESTRUCTIVE_EXTERNAL,
				{},
				{
					...DEFAULT_ASSISTANT_POLICY,
					allowedTools: ["publish"],
					blockedTools: ["publish"],
				},
			),
		).toContain("blocked");
	});

	it("leaves ordinary text and empty phone fields alone", () => {
		expect(redactContact({ phone: "", title: "Engineer @ Acme", schema: { phone: { type: "string" } } })).toEqual({
			phone: "",
			title: "Engineer @ Acme",
			schema: { phone: { type: "string" } },
		});
		expect(redactContact("[draft] mailto:sam@example.co.uk")).toBe(`[draft] mailto:${HIDDEN_EMAIL}`);
	});
});
