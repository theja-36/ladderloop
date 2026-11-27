import { describe, expect, it } from "vite-plus/test";
import { buildDatesIcs } from "./ics";

describe("buildDatesIcs", () => {
	it("writes each date as a whole day, across a month end, with its text escaped", () => {
		const ics = buildDatesIcs(
			[{ uid: "a", title: "Closing date: Fictional, Co; intern", date: "2026-11-30" }],
			new Date("2026-11-27T10:00:00Z"),
		);
		expect(ics).toContain("DTSTART;VALUE=DATE:20261130\r\nDTEND;VALUE=DATE:20261201\r\n");
		expect(ics).toContain("SUMMARY:Closing date: Fictional\\, Co\\; intern");
		expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
	});
});
