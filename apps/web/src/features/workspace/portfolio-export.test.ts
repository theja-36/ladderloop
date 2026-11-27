import type { PortfolioData } from "@reactive-resume/schema/workspace";
import { describe, expect, it } from "vite-plus/test";
import { contactDetails, portfolioHtml, shownSections } from "./portfolio-export";

const data: PortfolioData = {
	title: 'Avery <script>alert("x")</script>',
	headline: "",
	about: "Line one\nline two\n\nSecond & last",
	template: "plain",
	sections: [
		{
			id: "a",
			title: "Projects",
			visible: true,
			items: [
				{
					id: "1",
					title: "Ledger",
					text: "<img src=x onerror=alert(1)>",
					link: "https://example.test/?a=1&b=2",
					source: { kind: "typed", id: "" },
				},
				{ id: "2", title: "", text: "  ", link: "", source: { kind: "typed", id: "" } },
				{ id: "3", title: "Bad", text: "", link: "javascript:alert(1)", source: { kind: "typed", id: "" } },
			],
		},
		{
			id: "b",
			title: "Hidden",
			visible: false,
			items: [{ id: "4", title: "Secret", text: "", link: "", source: { kind: "typed", id: "" } }],
		},
	],
};

describe("the exported portfolio file", () => {
	it("escapes every word, runs no script, requests nothing and drops unsafe links", () => {
		const html = portfolioHtml(data);
		expect(html).not.toContain("<script");
		expect(html).not.toContain("<img");
		expect(html).not.toContain("javascript:");
		expect(html).toContain("&lt;script&gt;");
		expect(html).toContain('href="https://example.test/?a=1&amp;b=2"');
		expect(html).toContain("default-src 'none'");
		expect(html).toContain("<p>Line one<br>line two</p><p>Second &amp; last</p>");
	});

	it("leaves out hidden sections and empty items", () => {
		expect(portfolioHtml(data)).not.toContain("Secret");
		expect(shownSections(data)[0]?.items.map((item) => item.id)).toEqual(["1", "3"]);
	});

	it("points out contact details before they leave with the file", () => {
		expect(contactDetails(data)).toEqual([]);
		expect(
			contactDetails({ ...data, about: "Write to avery@example.test or +44 7700 900123. Founded 2019-2024." }),
		).toEqual(["avery@example.test", "+44 7700 900123"]);
	});
});
