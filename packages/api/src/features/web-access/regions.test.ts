import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resolveRegions, searchScope } from "./regions";

const fixtures = vi.hoisted(() => ({ profile: vi.fn() }));
vi.mock("../career/service", () => ({ careerService: { profile: fixtures.profile } }));

// D-009: searches target exactly the countries the user chose, never ones inferred from a time zone.
describe("resolveRegions", () => {
	it("keeps a chosen list in order", () => {
		expect(resolveRegions(["DE", "FR"])).toEqual(["DE", "FR"]);
	});

	it("targets no country when unset or anywhere", () => {
		expect(resolveRegions(undefined)).toEqual([]);
		expect(resolveRegions(null)).toEqual([]);
		expect(resolveRegions([])).toEqual([]);
	});
});

describe("searchScope", () => {
	beforeEach(() => fixtures.profile.mockReset());

	it("reads the profile once and returns its chosen countries and locations", async () => {
		fixtures.profile.mockResolvedValue({ locations: ["Berlin"], searchRegions: ["JP"] });

		await expect(searchScope("user-1")).resolves.toEqual({ regions: ["JP"], locations: ["Berlin"] });
		expect(fixtures.profile).toHaveBeenCalledTimes(1);
		expect(fixtures.profile).toHaveBeenCalledWith("user-1");
	});

	it("targets no country when none is chosen", async () => {
		fixtures.profile.mockResolvedValue({ locations: [], searchRegions: undefined });

		await expect(searchScope("user-1")).resolves.toEqual({ regions: [], locations: [] });
	});
});
