import { describe, expect, it, vi } from "vite-plus/test";

const flags = vi.hoisted(() => ({ FLAG_ENABLE_JOB_SOURCE_FETCH: false }));
vi.mock("@reactive-resume/env/server", () => ({ env: flags }));

const { assertPageReadingAllowed } = await import("./page-reading");

describe("assistant page reading", () => {
	it("is off by default and tells the model to ask for pasted text", () => {
		expect(() => assertPageReadingAllowed()).toThrow(/turned off.*paste/);
	});

	it("stays off with the operator switch on, because no source is permitted", () => {
		flags.FLAG_ENABLE_JOB_SOURCE_FETCH = true;
		expect(() => assertPageReadingAllowed()).toThrow(/turned off/);
	});
});
