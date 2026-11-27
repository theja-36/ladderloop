import { describe, expect, it } from "vite-plus/test";
import { postingRequirements } from "./posting-requirements";

describe("the lines a posting asks for", () => {
	it("keeps the lines under a requirements heading and drops what is offered", () => {
		const posting =
			"About us\nWe make things.\n\nRequirements\n- SQL and dashboards\n\nBenefits\n- Free lunch experience";
		expect(postingRequirements(posting)).toEqual(["SQL and dashboards"]);
	});
});
