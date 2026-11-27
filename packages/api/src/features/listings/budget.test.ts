import { describe, expect, it } from "vite-plus/test";
import { createHostGate, requestPolicyFor } from "./budget";

describe("per-host request budget", () => {
	const make = () => {
		let clock = 0;
		const slept: number[] = [];
		const gate = createHostGate(
			() => clock,
			async (ms) => {
				slept.push(ms);
				clock += ms;
			},
		);
		return { gate, slept, advance: (ms: number) => (clock += ms) };
	};
	const policy = { maxPerTick: 2, minIntervalMs: 2000 };

	it("allows the budgeted reads of a host and refuses the next one in the same tick", async () => {
		const { gate } = make();
		expect(await gate.acquire("boards.example", policy)).toBe(true);
		expect(await gate.acquire("boards.example", policy)).toBe(true);
		expect(await gate.acquire("boards.example", policy)).toBe(false);
	});
	it("spaces two requests to one host by the minimum interval", async () => {
		const { gate, slept } = make();
		await gate.acquire("boards.example", policy);
		await gate.acquire("boards.example", policy);
		expect(slept).toEqual([2000]);
	});
	it("does not make one host wait for another", async () => {
		const { gate, slept } = make();
		await gate.acquire("a.example", policy);
		await gate.acquire("b.example", policy);
		expect(slept).toEqual([]);
	});
	it("does not wait when the interval has already passed", async () => {
		const { gate, slept, advance } = make();
		await gate.acquire("a.example", policy);
		advance(5000);
		await gate.acquire("a.example", policy);
		expect(slept).toEqual([]);
	});
	it("has a slower, single-read policy for USAJOBS and a courteous default elsewhere", () => {
		expect(requestPolicyFor("usajobs")).toEqual({ maxPerTick: 1, minIntervalMs: 5000 });
		expect(requestPolicyFor("greenhouse").minIntervalMs).toBeGreaterThanOrEqual(1000); // Lever robots.txt asks for 1 s
	});
});
