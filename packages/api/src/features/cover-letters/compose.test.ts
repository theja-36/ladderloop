import { describe, expect, it } from "vite-plus/test";
import { checkLetter, composeLetter, letterText } from "./compose";

const input = {
	role: "Data Analyst",
	company: "Northwind",
	facts: ["I built a <dashboard> for 3 teams", "I cleaned survey data", "I ran a study group", "I tutored", "I sang"],
	tone: "direct" as const,
	length: "standard" as const,
};

describe("a letter from the person's own sentences", () => {
	it("quotes their facts, escaped, and leaves what it can't know as slots", () => {
		const html = composeLetter(input);
		expect(html).toContain("I built a &lt;dashboard&gt; for 3 teams");
		expect(html).not.toContain("I sang");
		expect(html.match(/\[[^\]]+\]/g)).toHaveLength(2);
		expect(composeLetter({ ...input, length: "short" })).not.toContain("study group");
		expect(composeLetter({ ...input, facts: [] })).toContain("[Describe one thing you have done");
		expect(composeLetter({ ...input, tone: "formal" })).toContain("I am writing to apply");
	});

	it("invents no number, claim or feeling of its own", () => {
		const text = letterText(composeLetter({ ...input, facts: [] }));
		expect(text).not.toMatch(/\d|passion|excited|proven|expert|years/i);
	});
});

describe("letter checks", () => {
	const base = { company: "Northwind", sources: ["Built a dashboard for 3 teams"], otherCompanies: ["Globex"] };
	const codes = (html: string) => checkLetter({ ...base, html }).map((finding) => finding.code);

	it("finds unfilled slots, numbers with no source and the wrong employer", () => {
		const found = checkLetter({
			...base,
			html: "<p>Dear Globex, [why] I cut costs by 40% for 3 teams.</p>",
		});
		expect(found).toEqual([
			{ code: "placeholder", detail: "[why]" },
			{ code: "unsupported-number", detail: "40%" },
			{ code: "other-company", detail: "Globex" },
			{ code: "company-missing", detail: "Northwind" },
		]);
	});

	it("passes a letter whose claims have sources", () => {
		expect(codes("<p>To Northwind: I built a dashboard for 3 teams.</p>")).toEqual([]);
		expect(codes("<p></p>")).toEqual(["empty"]);
		expect(codes(`<p>Northwind ${"word ".repeat(401)}</p>`)).toEqual(["long"]);
	});
});
