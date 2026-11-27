import z from "zod";

/** What stands in for contact details when they are hidden. The address passes email validation and goes nowhere. */
export const HIDDEN_PHONE = "[hidden]";
export const HIDDEN_EMAIL = "hidden@redacted.invalid";
export const ASSISTANT_ACTIVITY_DAYS = 90;
/** Tools that hand back a rendered file or a link to one, whose contact details can't be hidden. */
export const CONTACT_FILE_TOOLS: ReadonlySet<string> = new Set([
	"download_resume_pdf",
	"api_rest_document_exports_resume",
	"api_rest_document_exports_letter",
]);

const toolNames = z
	.array(z.string().regex(/^[a-z0-9_:-]{1,100}$/))
	.max(200)
	.default([]);

/** What a connected assistant may do, on top of what its key or connection already allows. */
export const assistantPolicySchema = z.strictObject({
	write: z.boolean(),
	destructive: z.boolean(),
	external: z.boolean(),
	hideContact: z.boolean(),
	/** Single tools approved even though their kind is off. */
	allowedTools: toolNames,
	/** Single tools never to run. Blocking wins. */
	blockedTools: toolNames,
});
export type AssistantPolicy = z.infer<typeof assistantPolicySchema>;

/** Until the owner says otherwise: read and add, nothing that changes, deletes or leaves the account. */
export const DEFAULT_ASSISTANT_POLICY: AssistantPolicy = {
	write: true,
	destructive: false,
	external: false,
	hideContact: true,
	allowedTools: [],
	blockedTools: [],
};

export const assistantActivitySchema = z.strictObject({
	id: z.string(),
	name: z.string(),
	category: z.enum(["read", "write", "destructive", "external"]),
	outcome: z.enum(["ok", "error", "refused"]),
	method: z.enum(["apiKey", "bearer", "session"]),
	createdAt: z.date(),
});
export type AssistantActivity = z.infer<typeof assistantActivitySchema>;

export const assistantAccessSchema = z.strictObject({
	policy: assistantPolicySchema,
	activity: z.array(assistantActivitySchema),
});
