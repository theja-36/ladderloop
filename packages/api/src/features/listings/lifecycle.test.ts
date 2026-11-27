import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { describe, expect, it } from "vite-plus/test";
import {
	backoffSeconds,
	BLOCK_AFTER_FAILURES,
	CLOSE_AFTER_MISSING_POLLS,
	jitteredInterval,
	nextSourceState,
	parseRetryAfter,
	planUpsert,
} from "./lifecycle";

const incoming = (id: string, hash = "h") => ({ listing: { externalId: id } as NormalizedListing, contentHash: hash });
const row = (id: string, overrides = {}) => ({
	id: `row-${id}`,
	externalId: id,
	contentHash: "h",
	status: "open" as const,
	missingPolls: 0,
	...overrides,
});

describe("planUpsert", () => {
	it("inserts new, keeps seen, and flags change and reopening", () => {
		const plan = planUpsert(
			[row("a"), row("b", { contentHash: "old" }), row("c", { status: "closed" })],
			[incoming("a"), incoming("b"), incoming("c"), incoming("d")],
			true,
		);
		expect(plan.inserts.map((entry) => entry.listing.externalId)).toEqual(["d"]);
		expect(plan.seen.map((entry) => [entry.id, entry.changed, entry.reopened])).toEqual([
			["row-a", false, false],
			["row-b", true, false],
			["row-c", false, true],
		]);
	});
	it("ignores duplicates inside one feed", () => {
		expect(planUpsert([], [incoming("a"), incoming("a")], true).inserts).toHaveLength(1);
	});
	it("counts a miss only on a complete read and closes at the limit", () => {
		const existing = [row("a", { missingPolls: CLOSE_AFTER_MISSING_POLLS - 1 }), row("b")];
		const plan = planUpsert(existing, [incoming("b")], true);
		expect(plan.missed).toEqual([{ id: "row-a", missingPolls: CLOSE_AFTER_MISSING_POLLS, close: true }]);
		const twoMore = planUpsert([row("a", { missingPolls: 0 }), row("b")], [incoming("b")], true);
		expect(twoMore.missed).toEqual([{ id: "row-a", missingPolls: 1, close: false }]);
	});
	it("never closes anything on a partial read", () => {
		const plan = planUpsert([row("a", { missingPolls: 2 })], [], false);
		expect(plan.missed).toEqual([]);
		expect(plan.untrusted).toBe("partial");
	});
	it("treats an empty feed against many open listings as a broken read, not mass closure", () => {
		const open = Array.from({ length: 6 }, (_, index) => row(`x${index}`, { missingPolls: 2 }));
		const plan = planUpsert(open, [], true);
		expect(plan.missed).toEqual([]);
		expect(plan.untrusted).toBe("suspicious-drop");
	});
	it("does count an empty feed for a small board", () => {
		expect(planUpsert([row("a", { missingPolls: 2 })], [], true).missed).toEqual([
			{ id: "row-a", missingPolls: 3, close: true },
		]);
	});
	it("does not touch already closed listings", () => {
		expect(planUpsert([row("a", { status: "closed" })], [incoming("b")], true).missed).toEqual([]);
	});
});

describe("backoff and state", () => {
	it("doubles from a quarter interval and caps at a day", () => {
		expect(backoffSeconds(1, 3600)).toBe(900);
		expect(backoffSeconds(2, 3600)).toBe(1800);
		expect(backoffSeconds(3, 3600)).toBe(3600);
		expect(backoffSeconds(20, 21_600)).toBe(86_400);
	});
	it("honours Retry-After when it is longer, capped at a day", () => {
		expect(backoffSeconds(1, 3600, 7200)).toBe(7200);
		expect(backoffSeconds(1, 3600, 100)).toBe(900);
		expect(backoffSeconds(1, 3600, 10_000_000)).toBe(86_400);
	});
	it("parses Retry-After seconds and dates", () => {
		const now = new Date("2026-11-19T12:00:00Z");
		expect(parseRetryAfter("120", now)).toBe(120);
		expect(parseRetryAfter("Thu, 19 Nov 2026 12:05:00 GMT", now)).toBe(300);
		expect(parseRetryAfter("soon", now)).toBeNull();
		expect(parseRetryAfter(null, now)).toBeNull();
	});
	it("keeps jitter within ten percent", () => {
		expect(jitteredInterval(1000, 0)).toBe(900);
		expect(jitteredInterval(1000, 1)).toBe(1100);
		expect(jitteredInterval(1000, 0.5)).toBe(1000);
	});
	it("resets on success and records partial reads", () => {
		const now = new Date("2026-11-19T12:00:00Z");
		const ok = nextSourceState(
			{ consecutiveFailures: 3, pollIntervalSeconds: 3600 },
			{ kind: "ok", partial: false },
			now,
			0.5,
		);
		expect(ok).toMatchObject({ lastStatus: "ok", consecutiveFailures: 0, backoffUntil: null });
		expect(ok.nextPollAt?.getTime()).toBe(now.getTime() + 3600_000);
		expect(
			nextSourceState({ consecutiveFailures: 0, pollIntervalSeconds: 3600 }, { kind: "ok", partial: true }, now, 0.5)
				.lastStatus,
		).toBe("partial");
	});
	it("backs off on failure and blocks after repeated failures", () => {
		const now = new Date("2026-11-19T12:00:00Z");
		const first = nextSourceState({ consecutiveFailures: 0, pollIntervalSeconds: 3600 }, { kind: "error" }, now, 0.5);
		expect(first).toMatchObject({ lastStatus: "error", consecutiveFailures: 1 });
		expect(first.backoffUntil?.getTime()).toBe(now.getTime() + 900_000);
		const last = nextSourceState(
			{ consecutiveFailures: BLOCK_AFTER_FAILURES - 1, pollIntervalSeconds: 3600 },
			{ kind: "error" },
			now,
			0.5,
		);
		expect(last).toMatchObject({ lastStatus: "blocked", nextPollAt: null });
	});
});
