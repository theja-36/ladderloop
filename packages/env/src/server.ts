import { isIP } from "node:net";
import { isAbsolute, join } from "node:path";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";
import { isAPIKeyOptional } from "@reactive-resume/ai/defaults";
import { aiProviderSchema } from "@reactive-resume/ai/types";
import { findWorkspaceRoot } from "@reactive-resume/utils/monorepo.node";
import { deploymentEnvironment } from "./deployment";

const workspaceRoot = process.env.CLOUDFLARE === "1" ? null : findWorkspaceRoot();

if (workspaceRoot) {
	try {
		// Native stand-in for dotenv: existing process.env still wins over file values.
		process.loadEnvFile(join(workspaceRoot, ".env"));
	} catch (error) {
		// A missing .env is expected (e.g. production with injected env); anything else is a real problem.
		if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
	}
}

// ioredis authenticates as `AUTH <username> <password>`; a bare "redis://value@host" (userinfo with no colon) puts
// that value in the username slot and Redis rejects the resulting auth. Password-only servers (redis-server
// --requirepass) need an empty username — "redis://:<pass>@<host>" — or the built-in ACL user,
// "redis://default:<pass>@<host>". A named user with an explicitly empty password ("redis://user:@host") stays
// valid: Redis accepts `AUTH <user> ""` for passwordless (`nopass`) ACL users.
/** A comma-separated list, trimmed and without empty entries; each entry must match `item`. Empty when unset. */
const commaList = (item: z.ZodType<string, string>) =>
	z
		.string()
		.transform((value) =>
			value
				.split(",")
				.map((entry) => entry.trim())
				.filter(Boolean),
		)
		.pipe(z.array(item))
		.default([]);

const REDIS_URL_USERINFO_MESSAGE =
	"REDIS_URL userinfo has no password field. For password-only auth (redis --requirepass) use " +
	"redis://:<password>@<host>; for ACL users use redis://<user>:<password>@<host> (default is the built-in user; " +
	"nopass users may keep the password empty, e.g. redis://<user>:@<host>).";

function hasCompleteUserinfo(raw: string): boolean {
	// Checks run even when the earlier URL-format check has already failed, so this must never throw:
	// a malformed URL reaching `new URL()` surfaces as an unhandled parse crash instead of a validation
	// error. Format errors are the URL check's job — only classify complete, parseable URLs here.
	if (!URL.canParse(raw)) return true;

	// The URL parser normalizes an empty password away ("redis://user:@host" parses like
	// "redis://user@host"), so the colon that separates the password field must be read from the raw
	// authority. Userinfo ends at the last "@" before the authority terminator; a userinfo without a
	// colon is exactly the password-in-username-slot shape ioredis mis-authenticates.
	const schemeEnd = raw.indexOf("://");
	if (schemeEnd === -1) return true; // no authority, so no userinfo
	const authorityStart = schemeEnd + 3;
	const terminator = raw.slice(authorityStart).search(/[/?#]/);
	const authority =
		terminator === -1 ? raw.slice(authorityStart) : raw.slice(authorityStart, authorityStart + terminator);
	const userinfoEnd = authority.lastIndexOf("@");
	// `userinfoEnd === 0` is an empty userinfo ("redis://@host") — ioredis reads it exactly like no
	// userinfo and sends no AUTH, so it passes the same way a missing "@" does.
	if (userinfoEnd <= 0) return true;
	return authority.slice(0, userinfoEnd).includes(":");
}

// vercel.json caps the function at 300 seconds; the run must end a minute earlier so the reply can still be saved.
// Self-hosted runs stay well inside the 15-minute stale-run TTL.
const MAX_AGENT_RUN_TIMEOUT_MS = process.env.VERCEL?.trim() === "1" ? 240_000 : 600_000;

export const env = createEnv({
	server: {
		// Application
		CLOUDFLARE: z.stringbool().default(false),
		APP_URL: z.url({ protocol: /https?/ }),
		APP_REVISION: z
			.string()
			.regex(/^[a-f0-9]{40}$/)
			.optional(),
		FONT_MIRROR_URL: z
			.string()
			.trim()
			.pipe(z.url({ protocol: /^https?$/ }))
			.refine((value) => {
				// Zod still runs this refine after `z.url` reports an invalid value.
				if (!URL.canParse(value)) return true;
				const url = new URL(value);
				return !url.username && !url.password && !/[?#]/.test(value);
			}, "Font mirror URL must not contain credentials, a query string or a fragment")
			.transform((value) => value.replace(/\/+$/, ""))
			.optional(),
		WEB_FONT_BASE_URL: z
			.url({ protocol: /^https?$/ })
			.refine((value) => !/[?#]/.test(value), "Font base URL must not contain a query string or fragment")
			.optional(),
		ROOT_RESUME_ID: z
			.string()
			.trim()
			.transform((value) => value || undefined)
			.optional(),
		// A second domain serving the same public pages as APP_URL (resumes, /<username>, the home page), e.g.
		// https://rx.cv. Sign-in and the editor stay on APP_URL. When set, it's the address shown and shared.
		APP_ALIAS_URL: z.url({ protocol: /^https?$/ }).optional(),
		// The host custom domains point a CNAME at, e.g. domains.rx.cv. Unset turns custom domains off.
		CUSTOM_DOMAIN_TARGET: z
			.string()
			.trim()
			.toLowerCase()
			.regex(
				/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/,
				"Use a host name such as domains.example.com",
			)
			.optional(),
		// Sent by Traefik's HTTP provider to read the custom domains' routers; at least 32 characters.
		CUSTOM_DOMAIN_PROVIDER_SECRET: z.string().min(32).optional(),
		// OlaCV API token: with FLAG_OLACV_SUGGESTION, Share checks which .cv names are free before suggesting one.
		OLACV_API_KEY: z.string().trim().min(1).optional(),
		SERVER_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
		TRUSTED_PROXIES: commaList(
			z.string().refine((range) => {
				const [address, prefix, ...rest] = range.split("/");
				const family = isIP(address ?? "");
				return (
					family > 0 &&
					rest.length === 0 &&
					(prefix === undefined || (/^\d+$/.test(prefix) && Number(prefix) <= (family === 4 ? 32 : 128)))
				);
			}, "TRUSTED_PROXIES must contain comma-separated IP addresses or CIDRs"),
		),

		// Database
		DATABASE_URL: z.url({ protocol: /postgres(ql)?/ }),
		DATABASE_MIGRATION_URL: z.url({ protocol: /postgres(ql)?/ }).optional(),
		DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
		STRICT_SCHEMA_CHECK: z.stringbool().default(false),

		// Authentication
		// It keys every session, auth token and signed link: production needs a random value, not a word.
		AUTH_SECRET: z
			.string()
			.min(1)
			.refine((value) => process.env.NODE_ENV !== "production" || value.length >= 32, {
				message: "AUTH_SECRET must be at least 32 characters in production. Generate one with openssl rand -hex 32.",
			}),
		BETTER_AUTH_API_KEY: z.string().min(1).optional(),
		// Domain verification token from the OpenAI plugin portal, served at /.well-known/openai-apps-challenge.
		OPENAI_APPS_CHALLENGE_TOKEN: z.string().trim().min(1).optional(),
		// Native app association files (empty lists leave the endpoints disabled).
		MOBILE_IOS_APP_IDS: commaList(z.string().regex(/^[A-Z0-9]{10}\.[A-Za-z0-9.-]+$/)),
		MOBILE_ANDROID_PACKAGES: commaList(z.string().regex(/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+$/)),
		MOBILE_ANDROID_CERT_SHA256: commaList(z.string().regex(/^(?:[A-Fa-f0-9]{2}:){31}[A-Fa-f0-9]{2}$/)),

		// Social Auth (Apple): client secret is a pre-signed Apple JWT.
		APPLE_CLIENT_ID: z.string().min(1).optional(),
		APPLE_CLIENT_SECRET: z.string().min(1).optional(),

		// Social Auth (Google)
		GOOGLE_CLIENT_ID: z.string().min(1).optional(),
		GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),

		// Social Auth (GitHub)
		GITHUB_CLIENT_ID: z.string().min(1).optional(),
		GITHUB_CLIENT_SECRET: z.string().min(1).optional(),

		// Social Auth (LinkedIn)
		LINKEDIN_CLIENT_ID: z.string().min(1).optional(),
		LINKEDIN_CLIENT_SECRET: z.string().min(1).optional(),

		// Custom OAuth Provider
		OAUTH_PROVIDER_NAME: z.string().min(1).optional(),
		OAUTH_CLIENT_ID: z.string().min(1).optional(),
		OAUTH_CLIENT_SECRET: z.string().min(1).optional(),
		OAUTH_DISCOVERY_URL: z.url({ protocol: /https?/ }).optional(),
		OAUTH_AUTHORIZATION_URL: z.url({ protocol: /https?/ }).optional(),
		OAUTH_TOKEN_URL: z.url({ protocol: /https?/ }).optional(),
		OAUTH_USER_INFO_URL: z.url({ protocol: /https?/ }).optional(),
		// The one redirect URI whose OAuth client may skip the consent screen (a signed first-party native app that alone
		// can receive it). Unset: no client skips consent.
		OAUTH_FIRST_PARTY_CALLBACK_URL: z.url({ protocol: /^https$/ }).optional(),
		OAUTH_SCOPES: z
			.string()
			.min(1)
			.transform((value) => value.split(" "))
			.default(["openid", "profile", "email"]),

		// Email (SMTP)
		SMTP_HOST: z.string().min(1).optional(),
		SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
		SMTP_USER: z.string().min(1).optional(),
		SMTP_PASS: z.string().min(1).optional(),
		SMTP_FROM: z.string().min(1).optional(),
		SMTP_SECURE: z.stringbool().default(false),

		// Storage (Optional)
		STORAGE_BACKEND: z.enum(["local", "s3", "blob", "r2"]),
		STORAGE_HEALTHCHECK_TIMEOUT_MS: z.coerce.number().int().positive().max(2_147_483_647).default(5_000),
		BLOB_READ_WRITE_TOKEN: z.string().min(1).optional(),
		BLOB_STORE_ID: z.string().min(1).optional(),
		DEPLOYMENT_NAMESPACE: z.string().regex(/^[a-zA-Z0-9._-]+$/),
		LOCAL_STORAGE_PATH: z.string().min(1).refine(isAbsolute, "LOCAL_STORAGE_PATH must be an absolute path").optional(),
		S3_ACCESS_KEY_ID: z.string().min(1).optional(),
		S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
		S3_REGION: z.string().default("us-east-1"),
		S3_ENDPOINT: z.url({ protocol: /https?/ }).optional(),
		S3_BUCKET: z.string().min(1).optional(),
		S3_FORCE_PATH_STYLE: z.stringbool().default(false),

		// AI Agent Workspace (optional until the agent feature is used)
		REDIS_URL: z
			.url({ protocol: /redis(s)?/ })
			.refine(hasCompleteUserinfo, REDIS_URL_USERINFO_MESSAGE)
			.optional(),
		ENCRYPTION_SECRET: z.string().min(32, "ENCRYPTION_SECRET must be at least 32 characters").optional(),
		CRON_SECRET: z.string().min(16, "CRON_SECRET must be at least 16 characters").optional(),

		// Optional search and enhanced reading; custom URLs are operator-controlled Firecrawl services.
		WEB_ACCESS_PROVIDER: z.enum(["firecrawl", "tavily", "exa"]).optional(),
		WEB_ACCESS_API_KEY: z.string().trim().min(1).optional(),
		WEB_ACCESS_API_URL: z.url({ protocol: /^https?$/ }).optional(),
		// Optional operator-controlled SearXNG that takes over web search only; reading still uses the connection above.
		WEB_SEARCH_SEARXNG_URL: z.url({ protocol: /^https?$/ }).optional(),
		AI_PROVIDER: aiProviderSchema.optional(),
		AI_MODEL: z.string().trim().min(1).optional(),
		AI_API_KEY: z.string().trim().min(1).optional(),
		AI_BASE_URL: z.url({ protocol: /^https?$/ }).optional(),
		// The Assistant's per-step and whole-run deadlines; raise them for slow local inference. Node's fetch gives up on a
		// provider that sends nothing for 300 seconds, and the documented proxies wait as long, so a step can't usefully exceed it.
		AI_AGENT_STEP_TIMEOUT_MS: z.coerce.number().int().positive().max(300_000).default(120_000),
		// An allowance of model requests per account per calendar week (the account's own time zone; Monday to Monday),
		// enforced on the server before each request is sent. 0 means no limit. This is the foundation for plan
		// entitlements: one predicate (`assertWithinAiAllowance`) that a plan lookup can later feed.
		AI_REQUESTS_PER_WEEK: z.coerce.number().int().nonnegative().max(1_000_000).default(0),
		// The same allowance for accounts on the Extended plan. Unset: Extended gets the standard number, so a plan never
		// grants more than the operator wrote down.
		AI_REQUESTS_PER_WEEK_EXTENDED: z.coerce.number().int().nonnegative().max(1_000_000).optional(),
		// Monthly AI credits per account, weighted by how costly the kind of work is (D-054). 0: no credit limit.
		AI_CREDITS_PER_MONTH: z.coerce.number().int().nonnegative().max(10_000_000).default(0),
		// A model server the operator runs and declares local (Ollama's API, for example http://127.0.0.1:11434/api).
		// "Local models only" allows requests to this origin and nowhere else. Unset: there is no local tier.
		AI_LOCAL_BASE_URL: z.url({ protocol: /^https?$/ }).optional(),
		AI_LOCAL_MODEL: z.string().trim().min(1).optional(),
		// US dollars per million tokens, keyed "provider/model", for example
		// {"openai/gpt-x":{"input":2.5,"output":10}}. Used only to estimate cost and enforce caps.
		AI_MODEL_PRICES: z
			.string()
			.transform((value, ctx) => {
				try {
					return JSON.parse(value) as unknown;
				} catch {
					ctx.addIssue({ code: "custom", message: "AI_MODEL_PRICES must be JSON." });
					return z.NEVER;
				}
			})
			.pipe(z.record(z.string(), z.strictObject({ input: z.number().nonnegative(), output: z.number().nonnegative() })))
			.optional(),
		// Estimated spend one account may reach per calendar month (UTC) on requests that are not local. 0: no cap.
		AI_MONTHLY_COST_CAP_USD: z.coerce.number().nonnegative().max(100_000).default(0),

		// Billing (D-027). `none` (the default) means no payment provider is configured: nothing can be bought, the plan
		// page says so, and webhooks return 404. `fixture` is a local test double and is refused in production.
		BILLING_PROVIDER: z.enum(["none", "fixture"]).default("none"),
		BILLING_WEBHOOK_SECRET: z.string().min(16).optional(),
		AI_AGENT_RUN_TIMEOUT_MS: z.coerce.number().int().positive().max(MAX_AGENT_RUN_TIMEOUT_MS).default(240_000),

		// Feature Flags
		FLAG_DISABLE_SIGNUPS: z.stringbool().default(false),
		FLAG_DISABLE_EMAIL_AUTH: z.stringbool().default(false),
		FLAG_ENABLE_GUEST_LOGIN: z.stringbool().default(false),
		FLAG_DISABLE_IMAGE_PROCESSING: z.stringbool().default(false),
		FLAG_DISABLE_API_RATE_LIMIT: z.stringbool().default(false),
		FLAG_ALLOW_UNSAFE_AI_BASE_URL: z.stringbool().default(false),
		FLAG_ALLOW_UNSAFE_OAUTH_REDIRECT_URI: z.stringbool().default(false),
		FLAG_OLACV_SUGGESTION: z.stringbool().default(false),
		// The public marketing pages (/, /ats-checker, /resume-templates) inherited from upstream. Off until lol has its
		// own: those paths redirect to /dashboard (sign-in when signed out) and leave the sitemap.
		FLAG_ENABLE_MARKETING_PAGES: z.stringbool().default(false),
		// Operator switch for fetching from a job source. It is only one of three gates: the source must also be
		// `permitted` in the job-source registry with documented authorization, and have an adapter. Off by default.
		FLAG_ENABLE_JOB_SOURCE_FETCH: z.stringbool().default(false),
		// USAJOBS reads need both, from the operator's own key request (docs/product-v2/usajobs-activation.md). The contact
		// address is sent as the User-Agent, as the API requires, so use a role address. Neither is used unless the
		// `usajobs` registry entry is permitted and the switch above is on.
		USAJOBS_API_KEY: z.string().trim().min(1).optional(),
		USAJOBS_CONTACT_EMAIL: z.email().optional(),
		// Adzuna reads need the operator's app id and key, and Adzuna's licence for a product that earns money (E-2). Used
		// only when the `adzuna` registry entry is permitted and FLAG_ENABLE_JOB_SOURCE_FETCH is on.
		ADZUNA_APP_ID: z.string().trim().min(1).optional(),
		ADZUNA_APP_KEY: z.string().trim().min(1).optional(),
		// Reed (UK) Jobseeker API key, sent as the basic-auth user name. Used only when the `reed` registry entry is
		// permitted; its terms for showing jobs in another product are not stated, so ask Reed first.
		REED_API_KEY: z.string().trim().min(1).optional(),
		// Department for Education "Find an apprenticeship" Display Advert API v2 subscription key (free, self-serve).
		APPRENTICESHIPS_API_KEY: z.string().trim().min(1).optional(),
		// NAV (Norway) job feed token, sent as a bearer token. A production token comes from NAV by email with written
		// agreement to its terms; the public test token rotates and is not for production.
		NAV_API_TOKEN: z.string().trim().min(1).optional(),
		// Jooble REST API keys, one per country site, as `uk=KEY,de=KEY`; each is sent in the URL path. Free tier: 100
		// requests a day per key.
		JOOBLE_API_KEYS: z.string().trim().min(1).optional(),
		// Browser push (Web Push with VAPID). Generate the pair once with `node tooling/ops/vapid-keys.mjs`; keep the
		// private key secret. The subject is a mailto: or https: contact for the push services.
		VAPID_PUBLIC_KEY: z.string().trim().min(40).optional(),
		VAPID_PRIVATE_KEY: z.string().trim().min(20).optional(),
		VAPID_SUBJECT: z
			.string()
			.trim()
			.regex(/^(mailto:|https:)/)
			.optional(),
		// Phone push through Expo's push service. Optional: Expo accepts requests without it unless the project enables
		// enhanced security, which then requires this access token.
		EXPO_ACCESS_TOKEN: z.string().trim().min(1).optional(),
		// Serves the synthetic "Sample listings" used for local review (docs/decisions.md D-033). Off by default: the
		// rows are invented, always labelled, and never counted as coverage. Not a source and needs no approval.
		FLAG_ENABLE_SAMPLE_LISTINGS: z.stringbool().default(false),
		// Lets a person ask this server to read one public GitHub repository (D-053). Off by default. Without a token
		// GitHub allows 60 requests an hour for the whole server.
		FLAG_ENABLE_GITHUB_READ: z.stringbool().default(false),
		// Lets people connect their own Gmail (D-084 to D-086): autopilot then sends applications to apply-by-email postings,
		// one follow-up and reply alerts, each under the person's consent. Off by default. Needs GOOGLE_CLIENT_ID/SECRET,
		// ENCRYPTION_SECRET, and, for public use, Google's verification of the scopes and a security assessment (O-26).
		FLAG_ENABLE_GMAIL: z.stringbool().default(false),
		// Saved-search digest email (docs/product-v2/digest-email.md). `off` writes in-app notices only. `outbox` renders
		// the email and saves it to a folder on this machine, sending nothing: for local review. `smtp` sends through the
		// SMTP settings above and needs the owner's approval to enable (O-4). A person must also opt in.
		DIGEST_EMAIL_MODE: z.enum(["off", "outbox", "smtp"]).default("off"),
		DIGEST_EMAIL_OUTBOX_DIR: z.string().min(1).optional(),
		// Instant new-match alerts (docs/product-v6/alerts-and-autopilot.md): the most alert emails one person can get in
		// an hour, whatever the number of matches. In-app notices are not capped. 0 turns alert email off.
		INSTANT_ALERTS_PER_HOUR: z.coerce.number().int().min(0).max(100).default(6),
	},
	runtimeEnv: deploymentEnvironment(process.env),
	emptyStringAsUndefined: true,
});

if (
	(env.WEB_ACCESS_PROVIDER || env.WEB_ACCESS_API_KEY || env.WEB_ACCESS_API_URL) &&
	(!env.WEB_ACCESS_PROVIDER ||
		(!env.WEB_ACCESS_API_KEY && !(env.WEB_ACCESS_PROVIDER === "firecrawl" && env.WEB_ACCESS_API_URL)) ||
		(env.WEB_ACCESS_PROVIDER !== "firecrawl" && env.WEB_ACCESS_API_URL))
) {
	throw new Error(
		"Web access requires WEB_ACCESS_PROVIDER and WEB_ACCESS_API_KEY; only Firecrawl accepts WEB_ACCESS_API_URL, which may be keyless.",
	);
}

if (
	(env.AI_PROVIDER || env.AI_MODEL || env.AI_API_KEY || env.AI_BASE_URL) &&
	(!env.AI_PROVIDER || !env.AI_MODEL || (!env.AI_API_KEY && !isAPIKeyOptional(env.AI_PROVIDER)))
) {
	throw new Error(
		"Server AI requires AI_PROVIDER, AI_MODEL and AI_API_KEY (the key is optional for Ollama and OpenAI-compatible servers).",
	);
}

// `.env.example` is public, and production Compose loads it as the base `env_file`: its secrets would let anyone sign
// auth tokens or read stored provider keys.
if (process.env.NODE_ENV === "production") {
	for (const [name, value] of [
		["AUTH_SECRET", env.AUTH_SECRET],
		["ENCRYPTION_SECRET", env.ENCRYPTION_SECRET],
	] as const) {
		if (value?.startsWith("change-me-to-a-secure-"))
			throw new Error(`${name} still has the example value from .env.example. Set a random one: openssl rand -hex 32`);
	}
}

// A test double must never receive real customers' events.
if (process.env.NODE_ENV === "production" && env.BILLING_PROVIDER === "fixture")
	throw new Error('BILLING_PROVIDER="fixture" is a local test double and is refused in production.');
if (env.BILLING_PROVIDER !== "none" && !env.BILLING_WEBHOOK_SECRET)
	throw new Error("BILLING_WEBHOOK_SECRET is required when a billing provider is configured.");

// The run deadline would always end a longer step first, so the step timeout would never apply.
if (env.AI_AGENT_STEP_TIMEOUT_MS > env.AI_AGENT_RUN_TIMEOUT_MS) {
	throw new Error(
		"AI_AGENT_STEP_TIMEOUT_MS must not exceed AI_AGENT_RUN_TIMEOUT_MS. Raise both for slow local models.",
	);
}

if (env.AI_PROVIDER === "openai-compatible" && !env.AI_BASE_URL) {
	throw new Error("The openai-compatible server AI provider requires AI_BASE_URL.");
}
