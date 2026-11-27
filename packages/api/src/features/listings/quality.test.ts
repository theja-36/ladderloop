import { describe, expect, it } from "vite-plus/test";
import { assessRead } from "./quality";

describe("parse-quality verdict", () => {
	it("accepts an empty feed: shrinkage is judged separately, by the close rules", () => {
		expect(assessRead({ entries: 0, parsed: 0 })).toEqual({ ok: true });
	});
	it("quarantines a payload whose expected container is missing (the feed changed shape)", () => {
		expect(assessRead({ entries: null, parsed: 0 })).toEqual({ ok: false, reason: "unrecognised-shape" });
	});
	it("quarantines a payload that has entries but none parse", () => {
		expect(assessRead({ entries: 40, parsed: 0 })).toEqual({ ok: false, reason: "no-yield" });
		expect(assessRead({ entries: 1, parsed: 0 })).toEqual({ ok: false, reason: "no-yield" });
	});
	it("quarantines a low parse yield once there are enough entries to judge", () => {
		expect(assessRead({ entries: 10, parsed: 4 })).toEqual({ ok: false, reason: "low-yield" });
		expect(assessRead({ entries: 10, parsed: 5 })).toEqual({ ok: true });
	});
	it("does not judge a ratio from fewer than four entries", () => {
		expect(assessRead({ entries: 3, parsed: 1 })).toEqual({ ok: true });
	});
});
