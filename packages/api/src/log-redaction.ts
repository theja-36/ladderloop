/**
 * What may be logged about a failure: its class, HTTP status and a short machine code. **Never its message.** A
 * provider's message can echo the request (a résumé, a posting) or a credential, and a render error's message can
 * carry the text that failed to render, so no part of a message is considered safe to keep. Nor is the error object or
 * its cause chain, which hold the request and response bodies.
 *
 * Operators who need more diagnose from the status, the class and the time, and reproduce with synthetic data.
 */
export function redactedErrorSummary(error: unknown) {
	const fields = error && typeof error === "object" ? (error as Record<string, unknown>) : {};
	const status = typeof fields.statusCode === "number" ? fields.statusCode : undefined;
	// Only a short token made of letters, digits and `_ . -` (an error code such as "ECONNRESET"): free text isn't.
	const code = typeof fields.code === "string" && /^[A-Za-z0-9_.-]{1,40}$/.test(fields.code) ? fields.code : undefined;
	const name = error instanceof Error && /^[A-Za-z0-9_.]{1,60}$/.test(error.name) ? error.name : typeof error;
	return { name, ...(status ? { status } : {}), ...(code ? { code } : {}) };
}
