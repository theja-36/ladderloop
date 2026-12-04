import { describe, expect, it } from "vite-plus/test";
import { normalizedListingSchema } from "@reactive-resume/schema/listings";
import fixture from "./fixtures/le-forem.json";
import { leForem } from "./le-forem";

const valid = (rows: unknown[]) => rows.map((row) => normalizedListingSchema.parse(row));

describe("le-forem adapter (fixture shape, not a live read)", () => {
	const rows = valid(leForem.normalize(fixture, { token: "latest" }));

	it("keeps offers with an id, title, employer and https leforem.be link, and skips the rest", () => {
		expect(rows.map((row) => row.externalId)).toEqual(["9000001", "9000002", "9000003"]);
	});

	it("maps the fields the dataset states and leaves the rest empty", () => {
		expect(rows[0]).toMatchObject({
			title: "Analyste de données",
			company: "Fictive Données SRL",
			kind: "job",
			country: "BE",
			city: "Namur",
			locations: ["Namur, Province de Namur", "Liège, Province de Liège"],
			employmentType: "full-time",
			arrangement: null,
			description: "",
			salary: null,
			deadline: null,
			postedAt: "2026-12-03T00:00:00.000Z",
			expiresAt: "2027-01-31T00:00:00.000Z",
			listingUrl: "https://www.leforem.be/recherche-offres/offre-detail/9000001",
			applyUrl: "https://www.leforem.be/recherche-offres/offre-detail/9000001",
			sponsorship: [],
			applicantCount: null,
		});
	});

	it("reads multivalued fields given as plain strings", () => {
		expect(rows[1]).toMatchObject({ city: "Charleroi", locations: ["Charleroi, Province de Hainaut"], country: "BE" });
	});

	it("marks internships and maps contract and regime only when unambiguous", () => {
		expect(rows[1]).toMatchObject({ kind: "internship", employmentType: null, expiresAt: null });
		expect(rows[2]).toMatchObject({ kind: "job", employmentType: "temporary" });
	});

	it("gives no country when no NUTS code states one", () => {
		expect(rows[2]?.country).toBeNull();
	});

	it("never throws on a missing container", () => {
		expect(leForem.normalize(null, { token: "latest" })).toEqual([]);
		expect(leForem.countEntries({})).toBeNull();
		expect(leForem.countEntries(fixture)).toBe(7);
	});

	it("builds the board URLs", () => {
		expect(leForem.boardUrl({ token: "latest" })).toBe(
			"https://www.odwb.be/api/explore/v2.1/catalog/datasets/offres-d-emploi-forem/records?limit=100&order_by=datedebutdiffusion+desc",
		);
		const search = new URL(leForem.boardUrl({ token: "data-analyst" }));
		expect(search.searchParams.get("where")).toBe('search(titreoffre, "data analyst")');
		expect(search.searchParams.get("order_by")).toBe("datedebutdiffusion desc");
		expect(search.searchParams.get("limit")).toBe("100");
	});

	it("accepts only ASCII keyword tokens", () => {
		expect(leForem.validBoard?.("latest")).toBe(true);
		expect(leForem.validBoard?.("data-analyst")).toBe(true);
		expect(leForem.validBoard?.("Data")).toBe(false);
		expect(leForem.validBoard?.('a" or 1')).toBe(false);
		expect(leForem.validBoard?.("comptabilité")).toBe(false);
		expect(leForem.validBoard?.("-x")).toBe(false);
	});

	it("is complete only when total_count fits in the page", () => {
		expect(leForem.isComplete?.(fixture)).toBe(false);
		expect(leForem.isComplete?.({ total_count: 2, results: [{}, {}] })).toBe(true);
		expect(leForem.isComplete?.({ results: [] })).toBe(false);
	});
});
