/**
 * Reads one public repository from GitHub's REST API, without a token, when the operator has switched the reader on
 * and the person asks (D-053). Everything returned is untrusted text.
 */
import { ORPCError } from "@orpc/client";

export type ReadRepository = { description: string; languages: string[]; topics: string[]; readme: string };

const API = "https://api.github.com/repos";
const TIMEOUT_MS = 10_000;
const MAX_README = 8000;

export function repositoryPath(url: string) {
	const match = /^https:\/\/github\.com\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/.exec(url);
	const owner = match?.[1];
	const repo = match?.[2];
	if (!owner || !repo || repo === "." || repo === "..")
		throw new ORPCError("BAD_REQUEST", { message: "Use the address of one GitHub repository." });
	return `${owner}/${repo}`;
}

async function get(fetcher: typeof fetch, path: string, accept = "application/vnd.github+json") {
	let response: Response;
	try {
		response = await fetcher(`${API}/${path}`, {
			headers: { accept, "user-agent": "lol-evidence-reader", "x-github-api-version": "2022-11-28" },
			redirect: "error",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
	} catch {
		throw new ORPCError("BAD_GATEWAY", { message: "GitHub didn't answer. Try again, or type the details yourself." });
	}
	// GitHub allows 60 unauthenticated requests an hour for each server address.
	if ((response.status === 403 || response.status === 429) && response.headers.get("x-ratelimit-remaining") === "0") {
		const reset = Number(response.headers.get("x-ratelimit-reset"));
		throw new ORPCError("TOO_MANY_REQUESTS", {
			message: "GitHub's hourly limit for this server is used up. Try later, or type the details yourself.",
			data: { reset: Number.isFinite(reset) ? reset * 1000 : null },
		});
	}
	if (response.status === 429)
		throw new ORPCError("TOO_MANY_REQUESTS", { message: "GitHub asked this server to slow down. Try later." });
	return response;
}

const strings = (value: unknown, max: number, length: number) =>
	Array.isArray(value)
		? value.flatMap((entry) => (typeof entry === "string" ? [entry.slice(0, length)] : [])).slice(0, max)
		: [];

export async function readGithubRepository(url: string, fetcher: typeof fetch = fetch): Promise<ReadRepository> {
	const path = repositoryPath(url);
	const response = await get(fetcher, path);
	if (!response.ok) throw new ORPCError("NOT_FOUND", { message: "GitHub has no public repository at that address." });
	const repository = (await response.json()) as { private?: unknown; description?: unknown; topics?: unknown };
	if (repository.private !== false)
		throw new ORPCError("NOT_FOUND", { message: "GitHub has no public repository at that address." });

	const languages = await get(fetcher, `${path}/languages`);
	const readme = await get(fetcher, `${path}/readme`, "application/vnd.github.raw+json");
	const byBytes = languages.ok ? ((await languages.json()) as Record<string, unknown>) : {};
	return {
		description: typeof repository.description === "string" ? repository.description.slice(0, 500) : "",
		languages: Object.entries(byBytes)
			.sort(([, a], [, b]) => Number(b) - Number(a))
			.map(([name]) => name.slice(0, 40))
			.slice(0, 12),
		topics: strings(repository.topics, 30, 50),
		readme: readme.ok ? (await readme.text()).slice(0, MAX_README) : "",
	};
}
