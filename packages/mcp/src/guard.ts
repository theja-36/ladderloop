/**
 * What the account owner lets a connected assistant do, applied on top of the credential's own scopes: which kinds of
 * action run, whether contact details are hidden, and a log of every call. Nothing here can grant more than the
 * credential already has.
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import type { AssistantPolicy } from "@reactive-resume/schema/assistant-access";
import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";
import { CONTACT_FILE_TOOLS, HIDDEN_EMAIL, HIDDEN_PHONE } from "@reactive-resume/schema/assistant-access";
import { APP_NAME } from "@reactive-resume/utils/brand";

type Category = "read" | "write" | "destructive" | "external";
type Outcome = "ok" | "error" | "refused";

export type AssistantGuard = {
	policy: () => Promise<AssistantPolicy>;
	/** Only the name, kind and outcome are given: never arguments or results. */
	record: (entry: { name: string; category: Category; outcome: Outcome }) => Promise<void>;
};

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu;
const PHONE_KEY = /^(phone|phoneNumber|mobile|telephone)$/i;

/** Email addresses anywhere, and phone numbers in fields named as one. A number written into prose is not detected. */
export function redactContact(value: unknown): unknown {
	if (typeof value === "string") {
		if (/^\s*[[{]/.test(value)) {
			try {
				return JSON.stringify(redactContact(JSON.parse(value)), null, 2);
			} catch {
				// Not JSON after all: treat it as text.
			}
		}
		return value.replaceAll(EMAIL, HIDDEN_EMAIL);
	}
	if (Array.isArray(value)) return value.map(redactContact);
	if (!value || typeof value !== "object" || value instanceof Date) return value;
	return Object.fromEntries(
		Object.entries(value).map(([key, item]) => [
			key,
			PHONE_KEY.test(key) && typeof item === "string" && item.trim() ? HIDDEN_PHONE : redactContact(item),
		]),
	);
}

/** Rewrites the text of a tool, resource or prompt result. Addresses of records (`uri`) are left alone. */
function redactResult(result: unknown): unknown {
	if (!result || typeof result !== "object") return result;
	const block = (item: Record<string, unknown>): Record<string, unknown> => ({
		...item,
		...(typeof item.text === "string" ? { text: redactContact(item.text) } : {}),
		...(item.resource && typeof item.resource === "object"
			? { resource: block(item.resource as Record<string, unknown>) }
			: {}),
	});
	const source = result as Record<string, unknown>;
	const out: Record<string, unknown> = { ...source };
	if (Array.isArray(source.content)) out.content = source.content.map(block);
	if (Array.isArray(source.contents)) out.contents = source.contents.map(block);
	if (Array.isArray(source.messages))
		out.messages = source.messages.map((message: { content: Record<string, unknown> }) => ({
			...message,
			content: block(message.content),
		}));
	if (source.structuredContent) out.structuredContent = redactContact(source.structuredContent);
	return out;
}

const needs = (annotations: ToolAnnotations | undefined) => ({
	// A tool that doesn't say what it does is treated as doing all of it.
	write: annotations?.readOnlyHint !== true,
	destructive: annotations?.destructiveHint !== false,
	external: annotations?.openWorldHint !== false,
});

const categoryOf = (annotations: ToolAnnotations | undefined): Category => {
	const need = needs(annotations);
	return need.external ? "external" : need.destructive ? "destructive" : need.write ? "write" : "read";
};

const SETTINGS = `The account owner can change this in ${APP_NAME} under Settings → Developer → Assistant access.`;

/** Why a call may not run, or null. Pure, so the rules can be read and tested in one place. */
export function refusal(
	name: string,
	annotations: ToolAnnotations | undefined,
	args: unknown,
	policy: AssistantPolicy,
): string | null {
	const need = needs(annotations);
	if (policy.blockedTools.includes(name)) return `The account owner has blocked \`${name}\`. ${SETTINGS}`;
	if (!policy.allowedTools.includes(name)) {
		const missing = [
			need.write && !policy.write && "add records",
			need.destructive && !policy.destructive && "change or delete existing records",
			need.external && !policy.external && "act outside this account (publish, call AI or web services)",
		].filter(Boolean);
		if (missing.length > 0)
			return `The account owner has not allowed assistants to ${missing.join(" or ")}, so \`${name}\` did not run. Don't retry; tell the user. ${SETTINGS}`;
	}
	if (!policy.hideContact) return null;
	if (CONTACT_FILE_TOOLS.has(name))
		return `Contact details are hidden from assistants, and a rendered file would include them, so \`${name}\` did not run. ${SETTINGS}`;
	if (need.write) {
		const sent = JSON.stringify(args ?? null);
		if (sent.includes(HIDDEN_PHONE) || sent.includes(HIDDEN_EMAIL))
			return `The arguments contain a hidden-contact placeholder, which would overwrite the real value. Change only other fields. ${SETTINGS}`;
	}
	return null;
}

type Registration = (name: string, ...rest: unknown[]) => unknown;

/** Install before registering anything: every tool, resource and prompt registered afterwards goes through the guard. */
export function guardServer(server: McpServer, guard: AssistantGuard): void {
	let loaded: Promise<AssistantPolicy> | undefined;
	// Read on first use, so listing tools costs no query.
	const policy = () => (loaded ??= guard.policy());
	const record = async (name: string, category: Category, outcome: Outcome) => {
		try {
			await guard.record({ name, category, outcome });
		} catch {
			console.error("[MCP] Could not record assistant activity", { name });
		}
	};
	const target = server as unknown as Record<"registerTool" | "registerResource" | "registerPrompt", Registration>;

	const registerTool = target.registerTool.bind(server);
	target.registerTool = (name, ...rest) => {
		const [meta, handler] = rest as [{ annotations?: ToolAnnotations; inputSchema?: unknown }, Registration];
		const category = categoryOf(meta.annotations);
		return registerTool(name, meta, async (...call: unknown[]) => {
			const current = await policy();
			// The SDK passes arguments first only when the tool declares an input schema.
			const reason = refusal(name, meta.annotations, meta.inputSchema ? call[0] : undefined, current);
			if (reason) {
				await record(name, category, "refused");
				return { isError: true, content: [{ type: "text", text: reason }] };
			}
			let result: unknown;
			try {
				result = await (handler as (...input: unknown[]) => unknown)(...call);
			} catch (error) {
				await record(name, category, "error");
				throw error;
			}
			await record(name, category, (result as { isError?: boolean }).isError ? "error" : "ok");
			return current.hideContact ? redactResult(result) : result;
		});
	};

	for (const method of ["registerResource", "registerPrompt"] as const) {
		const register = target[method].bind(server);
		target[method] = (name, ...rest) => {
			const handler = rest.at(-1) as (...input: unknown[]) => unknown;
			return register(name, ...rest.slice(0, -1), async (...call: unknown[]) => {
				const current = await policy();
				const label = `${method === "registerPrompt" ? "prompt" : "resource"}:${name}`;
				if (current.blockedTools.includes(label)) {
					await record(label, "read", "refused");
					throw new McpError(ErrorCode.InvalidParams, `The account owner has blocked this. ${SETTINGS}`);
				}
				try {
					const result = await handler(...call);
					await record(label, "read", "ok");
					// The schema holds no one's details.
					return current.hideContact && name !== "resume-schema" ? redactResult(result) : result;
				} catch (error) {
					await record(label, "read", "error");
					throw error;
				}
			});
		};
	}
}
