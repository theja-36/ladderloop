import { createHash, randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@reactive-resume/email/transport", () => ({ sendEmail: vi.fn() }));

// Without OAUTH_FIRST_PARTY_CALLBACK_URL no OAuth client may skip the consent screen, whatever callback it registers.
// This guards the fork against trusting a callback on a domain it doesn't control (see docs/decisions.md).
const databaseURL = process.env.OAUTH_TEST_DATABASE_URL;
if (databaseURL) process.env.FLAG_ENABLE_GUEST_LOGIN = "true";
delete process.env.OAUTH_FIRST_PARTY_CALLBACK_URL;

describe.skipIf(!databaseURL)("first-party OAuth trust when no callback is configured", () => {
	it("asks for consent even for a client registered with only a native-app style callback", async () => {
		if (!databaseURL) return;
		process.env.DATABASE_URL = databaseURL;
		process.env.APP_URL = "http://localhost:33920";
		process.env.AUTH_SECRET = "oauth-integration-test-secret-only";
		const { handleAuth } = await import("./auth");
		const { db } = await import("@reactive-resume/db/client");
		const schema = await import("@reactive-resume/db/schema");
		const { eq } = await import("drizzle-orm");
		const origin = process.env.APP_URL;
		// The callback upstream used to trust, and a lookalike on a test domain: neither is trusted by default.
		const callbacks = ["https://rxresu.me/auth/native-callback", "https://app.example.test/auth/native-callback"];
		const post = (path: string, body: object, cookie = "") =>
			handleAuth(
				new Request(`${origin}/api/auth/${path}`, {
					method: "POST",
					headers: { "content-type": "application/json", origin, cookie },
					body: JSON.stringify(body),
				}),
			);

		const unique = randomBytes(6).toString("hex");
		const signup = await post("sign-up/email", {
			name: "Unset Trust Test",
			email: `unset-${unique}@example.com`,
			username: `unset-${unique}`,
			password: "password123",
		});
		expect(signup.status).toBe(200);
		const cookie = signup.headers
			.getSetCookie()
			.map((value) => value.split(";", 1)[0])
			.join("; ");
		const verifier = randomBytes(32).toString("base64url");

		for (const callback of callbacks) {
			const registered = await post("oauth2/register", {
				client_name: "Native app",
				redirect_uris: [callback],
				token_endpoint_auth_method: "none",
				application_type: "native",
			});
			expect(registered.status, await registered.clone().text()).toBe(201);
			const clientId = (await registered.json()).client_id as string;

			const [stored] = await db
				.select({ skipConsent: schema.oauthClient.skipConsent })
				.from(schema.oauthClient)
				.where(eq(schema.oauthClient.clientId, clientId));
			expect(stored?.skipConsent ?? false).toBe(false);

			const response = await handleAuth(
				new Request(
					`${origin}/api/auth/oauth2/authorize?${new URLSearchParams({
						client_id: clientId,
						redirect_uri: callback,
						response_type: "code",
						scope: "openid offline_access api:read api:write",
						code_challenge: createHash("sha256").update(verifier).digest("base64url"),
						code_challenge_method: "S256",
						resource: origin,
						state: "unset-state",
					})}`,
					{ headers: { cookie } },
				),
			);
			const location = new URL(response.headers.get("location") ?? "", origin);
			expect(location.pathname, location.href).toBe("/auth/consent");
			expect(location.searchParams.has("code")).toBe(false);
		}
	}, 30_000);
});
