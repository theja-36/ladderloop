import { describe, expect, it, vi } from "vite-plus/test";
import { readGithubRepository, repositoryPath } from "./github";
import { repositorySkills } from "./skills";

// A fake GitHub. Nothing here touches the network.
const reply = (body: unknown, init: ResponseInit = {}) =>
	new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 200, ...init });

const fake = (overrides: Record<string, () => Response> = {}) =>
	vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
		const url = String(input);
		const path = url.replace("https://api.github.com/repos/avery/ledger", "");
		const custom = overrides[path];
		if (custom) return custom();
		if (path === "") return reply({ private: false, description: "A synthetic ledger", topics: ["accounting"] });
		if (path === "/languages") return reply({ Shell: 10, TypeScript: 900 });
		if (path === "/readme") return reply("# Ledger\nBuilt with PostgreSQL.");
		return reply({}, { status: 404 });
	});

describe("reading one public repository", () => {
	it("accepts only a repository address on github.com", () => {
		expect(repositoryPath("https://github.com/avery/ledger.git")).toBe("avery/ledger");
		for (const url of [
			"https://github.com/avery",
			"https://evil.test/avery/ledger",
			"https://github.com.evil.test/avery/ledger",
			"https://github.com/avery/ledger/issues",
			"https://github.com/avery/..",
		])
			expect(() => repositoryPath(url)).toThrow();
	});

	it("reads three public endpoints without credentials", async () => {
		const fetcher = fake();
		await expect(readGithubRepository("https://github.com/avery/ledger", fetcher)).resolves.toEqual({
			description: "A synthetic ledger",
			languages: ["TypeScript", "Shell"],
			topics: ["accounting"],
			readme: "# Ledger\nBuilt with PostgreSQL.",
		});
		expect(fetcher).toHaveBeenCalledTimes(3);
		for (const [url, init] of fetcher.mock.calls) {
			expect(String(url).startsWith("https://api.github.com/repos/avery/ledger")).toBe(true);
			expect(Object.keys(init?.headers ?? {})).not.toContain("authorization");
			expect(init?.redirect).toBe("error");
		}
	});

	it("says when the hourly limit is used up, and when a repository isn't public", async () => {
		const limited = fake({
			"": () =>
				reply({}, { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1800000000" } }),
		});
		await expect(readGithubRepository("https://github.com/avery/ledger", limited)).rejects.toMatchObject({
			code: "TOO_MANY_REQUESTS",
			data: { reset: 1_800_000_000_000 },
		});
		for (const response of [() => reply({}, { status: 404 }), () => reply({ private: true })])
			await expect(
				readGithubRepository("https://github.com/avery/ledger", fake({ "": response })),
			).rejects.toMatchObject({ code: "NOT_FOUND" });
	});

	it("treats a missing README as empty and caps a long one", async () => {
		const none = await readGithubRepository(
			"https://github.com/avery/ledger",
			fake({ "/readme": () => reply("", { status: 404 }) }),
		);
		expect(none.readme).toBe("");
		const long = await readGithubRepository(
			"https://github.com/avery/ledger",
			fake({ "/readme": () => reply("x".repeat(20_000)) }),
		);
		expect(long.readme).toHaveLength(8000);
	});
});

describe("skills a repository's words support", () => {
	const repository = {
		languages: ["TypeScript"],
		topics: ["accounting"],
		readme: "## Notes\nStores entries in PostgreSQL. Not written in Java Script tooling.",
	};

	it("quotes the words, and looks only for the person's own skills", () => {
		expect(repositorySkills(repository, ["PostgreSQL", "Java", "Kubernetes", "typescript"])).toEqual([
			{ skill: "TypeScript", from: "language", quote: "TypeScript" },
			{ skill: "accounting", from: "topic", quote: "accounting" },
			{ skill: "PostgreSQL", from: "readme", quote: "Stores entries in PostgreSQL." },
			{ skill: "Java", from: "readme", quote: "Not written in Java Script tooling." },
		]);
		expect(repositorySkills({ ...repository, readme: "JavaScript only" }, ["Java"])).toHaveLength(2);
	});
});
