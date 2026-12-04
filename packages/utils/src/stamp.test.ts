import { describe, expect, it } from "vite-plus/test";
import { STAMP_INKS, stampInk } from "./stamp";

describe("stamp inks", () => {
	it("gives the same employer the same ink every time", () => {
		expect(stampInk("Northwind Labs")).toBe(stampInk("Northwind Labs"));
	});

	it("always picks one of the printable inks, even for an empty name", () => {
		for (const seed of ["", "A", "Çiçek Yazılım", "東京デザイン", "a".repeat(500)]) {
			expect(STAMP_INKS).toContain(stampInk(seed));
		}
	});
});
