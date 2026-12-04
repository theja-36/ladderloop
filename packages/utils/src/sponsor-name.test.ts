import { describe, expect, it } from "vite-plus/test";
import { matchSponsorNames, normalizeOrganisationName, sponsorNameKeys } from "./sponsor-name";

const match = (a: string, b: string) => matchSponsorNames(sponsorNameKeys(a), sponsorNameKeys(b));

describe("organisation name normalisation", () => {
	it("ignores case, accents, punctuation, legal forms and reads & as and", () => {
		expect(normalizeOrganisationName("Brontë & Sons Ltd.")).toBe("bronte and sons");
		expect(normalizeOrganisationName("NORTHERN WIDGETS LIMITED")).toBe("northern widgets");
		expect(normalizeOrganisationName("Harbour Analytics LLP")).toBe("harbour analytics");
		expect(normalizeOrganisationName("Kestrel Logistik GmbH")).toBe("kestrel logistik");
		expect(normalizeOrganisationName("Fen Works, Inc")).toBe("fen works");
		expect(normalizeOrganisationName("Moor PLC")).toBe("moor");
		expect(normalizeOrganisationName("Smith & Co Ltd")).toBe("smith");
		expect(normalizeOrganisationName("Kanaal Holding B.V.")).toBe("kanaal holding");
		expect(normalizeOrganisationName("AG Barr plc")).toBe("ag barr");
	});
});

describe("sponsor name matching", () => {
	it("matches the same organisation written two ways", () => {
		expect(match("Northern Widgets Ltd", "northern widgets limited")).toBe("exact");
		expect(match("Fen & Marsh Ltd", "Fen and Marsh Limited")).toBe("exact");
	});

	it("matches the same words in another order, and a split compound", () => {
		expect(match("Leeds Data Ltd", "Data Leeds Limited")).toBe("token-set");
		expect(match("Mc Donalds Fictional Ltd", "McDonalds Fictional Limited")).toBe("compact");
	});

	it("never maps one organisation to a different one", () => {
		expect(match("Apple Ltd", "Apple Tree Nursery Ltd")).toBeNull();
		expect(match("Acme Group Ltd", "Acme Ltd")).toBeNull();
		expect(match("Acme Holdings", "Acme")).toBeNull();
		expect(match("North Bank", "Northbank Trading")).toBeNull();
		expect(match("Birch Design Studio", "Birch Design")).toBeNull();
		expect(match("Delta Care Ltd", "Delta Cares Ltd")).toBeNull();
		expect(match("Oak Ltd", "Oak Tree Ltd")).toBeNull();
		// A legal-form word at the start or in the middle belongs to the name.
		expect(match("AG Barr plc", "Barr Ltd")).toBeNull();
		expect(match("Inc Arts Ltd", "Arts Ltd")).toBeNull();
		expect(match("Co Op Foods Ltd", "Op Foods Ltd")).toBeNull();
	});

	it("does not match empty or one-word names under the loose rules", () => {
		expect(match("", "")).toBeNull();
		expect(match("Ltd", "Plc")).toBeNull();
		expect(sponsorNameKeys("Oak Ltd").tokenKey).toBe("");
		expect(sponsorNameKeys("Oak Ltd").compactKey).toBe("");
	});

	it("is symmetric", () => {
		for (const [a, b] of [
			["Leeds Data Ltd", "Data Leeds Limited"],
			["Apple Ltd", "Apple Tree Nursery Ltd"],
		] as const)
			expect(match(a, b)).toBe(match(b, a));
	});
});
