// SPA session lookup. This stays in apps/web because @reactive-resume/auth is server-only.

import type { AuthSession } from "@reactive-resume/auth/types";
import { authClient } from "./client";

/** The session could not be checked, which says nothing about whether someone is signed in. */
export class SessionCheckError extends Error {
	constructor(
		message: string,
		readonly status?: number,
	) {
		super(message);
		this.name = "SessionCheckError";
	}
}

/** True for any refused request, from sign-in or the API, that carries HTTP 429. */
export const isRateLimited = (error: unknown) =>
	typeof error === "object" && error !== null && "status" in error && error.status === 429;

export const getSession = async (): Promise<AuthSession | null> => {
	const { data, error } = await authClient.getSession();
	if (error) {
		// HTTP 401 explicitly denotes an unauthenticated state or expired session.
		if (error.status === 401) return null;
		// For transient errors (e.g. 429 Too Many Requests, 5xx server/DB errors, network drops),
		// throw so callers can differentiate between unauthenticated and transient failures.
		throw new SessionCheckError(error.message || `Session check failed with status ${error.status}`, error.status);
	}
	return (data as AuthSession) ?? null;
};
