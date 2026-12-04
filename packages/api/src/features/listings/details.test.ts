import type { SourceAdapter } from "./adapters/types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { describe, expect, it } from "vite-plus/test";
import { withDetails } from "./details";
import { SourceFetchError } from "./poll";

const listing = (id: string): NormalizedListing => ({
	externalId: id,
	title: `Role ${id}`,
	company: "Fictional Co",
	kind: "job",
	country: null,
	city: null,
	locations: [],
	arrangement: null,
	employmentType: null,
	team: null,
	description: "",
	skills: [],
	salary: null,
	postedAt: null,
	deadline: null,
	internship: null,
	listingUrl: `https://jobs.example/${id}`,
	applyUrl: null,
	sponsorship: [],
	applicantCount: null,
});

const adapter = (maxPerRead: number): SourceAdapter => ({
	id: "smartrecruiters",
	registryId: "test-only",
	normalize: () => [],
	boardUrl: () => "https://api.example/list",
	countEntries: () => 0,
	details: {
		maxPerRead,
		provides: ["description", "listingUrl", "applyUrl", "sponsorship"],
		url: (entry) => `https://api.example/${entry.externalId}`,
		merge: (entry, raw) =>
			typeof raw === "string" && raw
				? { ...entry, description: raw, applyUrl: `https://jobs.example/${entry.externalId}/apply` }
				: null,
	},
});

describe("withDetails", () => {
	it("keeps stored text for known listings and fetches only new ones, up to the limit", async () => {
		const calls: string[] = [];
		const stored = new Map([
			[
				"1",
				{
					description: "Stored",
					listingUrl: "https://jobs.example/1",
					applyUrl: null,
					sponsorship: [],
					postedAt: "2026-01-01T00:00:00.000Z",
					expiresAt: null,
					employmentType: null,
					deadline: null,
				},
			],
		]);
		const result = await withDetails(
			[listing("1"), listing("2"), listing("3")],
			adapter(1),
			{ token: "t" },
			stored,
			async (url) => {
				calls.push(url);
				return "Fetched";
			},
		);
		expect(calls).toEqual(["https://api.example/2"]);
		// Only the fields the detail call provides come from the store; the list's postedAt stays.
		expect(result.listings[0]?.postedAt).toBeNull();
		expect(result.listings.map((entry) => [entry.externalId, entry.description])).toEqual([
			["1", "Stored"],
			["2", "Fetched"],
		]);
		// Listing 3 waits for a later read, so this read closes nothing.
		expect(result.complete).toBe(false);
	});
	it("is complete when every listing has its text", async () => {
		const result = await withDetails([listing("1")], adapter(5), { token: "t" }, new Map(), async () => "Text");
		expect(result).toMatchObject({ complete: true, fetched: 1 });
	});
	it("skips a posting that is gone, and stops at a rate limit or a spent budget", async () => {
		const gone = await withDetails([listing("1"), listing("2")], adapter(5), { token: "t" }, new Map(), async (url) => {
			if (url.endsWith("/1")) throw new SourceFetchError("HTTP 404", null, 404);
			return "Text";
		});
		expect(gone.listings.map((entry) => entry.externalId)).toEqual(["2"]);
		const calls: string[] = [];
		const limited = await withDetails(
			[listing("1"), listing("2")],
			adapter(5),
			{ token: "t" },
			new Map(),
			async (url) => {
				calls.push(url);
				throw new SourceFetchError("HTTP 429", 60, 429);
			},
		);
		expect(calls).toHaveLength(1);
		expect(limited).toMatchObject({ listings: [], complete: false });
		const spent = await withDetails([listing("1")], adapter(5), { token: "t" }, new Map(), async () => null);
		expect(spent).toMatchObject({ listings: [], complete: false, fetched: 0 });
	});
	it("does nothing for adapters without details", async () => {
		const result = await withDetails([listing("1")], {} as SourceAdapter, { token: "t" }, new Map(), async () => "x");
		expect(result).toEqual({ listings: [listing("1")], complete: true, fetched: 0 });
	});
});
