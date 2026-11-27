import { describe, expect, it } from "vite-plus/test";
import { detectSponsorshipEvidence } from "./evidence";
import { contentHash, dedupeKey, htmlToPlainText, normalizeName } from "./text";

describe("htmlToPlainText", () => {
	it("removes tags and scripts and keeps structure", () => {
		const text = htmlToPlainText("<p>Hello <b>team</b></p><script>alert(1)</script><ul><li>One</li><li>Two</li></ul>");
		expect(text).toBe("Hello team\n\n- One\n- Two");
		expect(text).not.toContain("alert");
	});
	it("decodes vendor-escaped HTML once, then strips it", () => {
		expect(htmlToPlainText("&lt;p&gt;Join &amp;amp; grow&lt;/p&gt;")).toBe("Join & grow");
		expect(htmlToPlainText("&lt;script&gt;steal()&lt;/script&gt;Hi")).toBe("Hi");
	});
	it("treats markup in a posting as text, never as something to run", () => {
		expect(htmlToPlainText('<img src=x onerror="alert(1)">Apply')).toBe("Apply");
	});
	it("caps the length", () => {
		expect(htmlToPlainText("x".repeat(100), 10)).toHaveLength(10);
	});
});

describe("names and keys", () => {
	it("normalises accents, punctuation and legal suffixes", () => {
		expect(normalizeName("Müller & Söhne GmbH")).toBe("muller and sohne");
		expect(normalizeName("ACME, Ltd.")).toBe("acme");
		expect(normalizeName("Acme Limited")).toBe(normalizeName("ACME LTD"));
	});
	it("builds a stable dedupe key", () => {
		expect(dedupeKey({ company: "Acme Ltd", title: "Data Analyst", country: "GB", city: "London" })).toBe(
			"acme|data analyst|GB|london",
		);
	});
	it("hashes equal content equally", () => {
		expect(contentHash({ a: 1 })).toBe(contentHash({ a: 1 }));
		expect(contentHash({ a: 1 })).not.toBe(contentHash({ a: 2 }));
	});
});

describe("detectSponsorshipEvidence", () => {
	it("returns quoted offers", () => {
		const result = detectSponsorshipEvidence(
			"We are a small team. Visa sponsorship is available for this role. Apply now.",
		);
		expect(result).toEqual([
			{ state: "offers", quote: "Visa sponsorship is available for this role.", field: "posting-text" },
		]);
	});
	it("returns quoted denials, including phrasings that also contain 'offer'", () => {
		expect(detectSponsorshipEvidence("We cannot offer visa sponsorship at this time.")[0]?.state).toBe("denies");
		expect(detectSponsorshipEvidence("No sponsorship is provided.")[0]?.state).toBe("denies");
	});
	it("keeps both when a posting says both", () => {
		const states = detectSponsorshipEvidence("Visa sponsorship is available. Internship roles: no sponsorship.").map(
			(e) => e.state,
		);
		expect(states).toEqual(["offers", "denies"]);
	});
	it("treats silence and vague mentions as unknown", () => {
		expect(detectSponsorshipEvidence("Great benefits and a friendly team.")).toEqual([]);
		expect(detectSponsorshipEvidence("Sponsorship of local charities is part of our culture.")).toEqual([]);
	});
});
