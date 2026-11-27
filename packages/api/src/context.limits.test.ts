import { describe, expect, it, vi } from "vite-plus/test";
import { createProcedureClient, os } from "@orpc/server";

// Which procedures carry the per-account request ceiling (D-026, D-029): every authenticated one, and nothing public.
// Probes, the auth endpoints and the billing webhook are not oRPC procedures at all, so the ceiling cannot reach them;
// `tooling/ops/load-check.mjs` shows that against a built server.

const calls = vi.hoisted(() => ({ account: 0 }));
vi.mock("@reactive-resume/auth/config", () => ({ auth: { api: {} }, verifyOAuthToken: vi.fn() }));
vi.mock("@reactive-resume/db/client", () => ({ db: {} }));
vi.mock("@reactive-resume/db/schema", () => ({ user: {} }));
vi.mock("drizzle-orm", () => ({ eq: () => "EQ" }));
vi.mock("./middleware/rate-limit", () => ({
	apiAccountRateLimit: os.middleware(({ next }) => {
		calls.account++;
		return next();
	}),
}));

const { publicProcedure, protectedProcedure } = await import("./context");
const user = {
	id: "u1",
	name: "n",
	email: "e@example.test",
	emailVerified: true,
	createdAt: new Date(),
	updatedAt: new Date(),
};
const context = {
	locale: "en-US",
	reqHeaders: new Headers(),
	user,
	authentication: { user, method: "session", permissions: ["read", "write", "delete"] },
} as never;

describe("per-account ceiling placement", () => {
	it("runs for an authenticated procedure, once per call", async () => {
		calls.account = 0;
		const procedure = protectedProcedure.route({ method: "GET", path: "/x" }).handler(() => "ok");
		await expect(createProcedureClient(procedure, { context })()).resolves.toBe("ok");
		expect(calls.account).toBe(1);
	});

	it("does not run for a public procedure", async () => {
		calls.account = 0;
		const procedure = publicProcedure.route({ method: "GET", path: "/y" }).handler(() => "ok");
		await expect(
			createProcedureClient(procedure, { context: { locale: "en-US", reqHeaders: new Headers() } as never })(),
		).resolves.toBe("ok");
		expect(calls.account).toBe(0);
	});

	it("does not run when the caller is not signed in (it answers 401 first, so anonymous traffic cannot spend an account's budget)", async () => {
		calls.account = 0;
		const procedure = protectedProcedure.route({ method: "GET", path: "/z" }).handler(() => "ok");
		await expect(
			createProcedureClient(procedure, { context: { locale: "en-US", reqHeaders: new Headers() } as never })(),
		).rejects.toMatchObject({ code: "UNAUTHORIZED" });
		expect(calls.account).toBe(0);
	});
});
