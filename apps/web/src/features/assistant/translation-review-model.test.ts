import { describe, expect, it } from "vite-plus/test";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { lostInTranslation, protectedTerms, translationRows } from "./translation-review-model";

const labels = {
	summary: "Summary",
	sectionTitle: (id: string) => id,
	entryTitle: (_: string, entry: Record<string, unknown>) => String(entry.company ?? ""),
	bullet: (n: number) => `bullet ${n}`,
	paragraph: (n: number) => `paragraph ${n}`,
};

function resume() {
	const data = structuredClone(defaultResumeData);
	data.basics.name = "Ada Example";
	data.basics.headline = "Data analyst";
	data.sections.experience.items.push({
		id: "job",
		hidden: false,
		company: "Northwind",
		position: "Intern",
		description: "<ul><li><p>Built 3 SQL dashboards in 2025.</p></li><li><p>Wrote docs.</p></li></ul>",
		roles: [],
	} as never);
	data.sections.skills.items.push({ id: "s", hidden: false, name: "SQL", keywords: ["public speaking"] } as never);
	return data;
}

describe("a translation done by hand", () => {
	it("pairs each line and writes only into the copy", () => {
		const source = resume();
		const copy = resume();
		const rows = translationRows(source, copy, labels, {});
		expect(rows.map((row) => row.source)).toEqual([
			"Data analyst",
			"Intern",
			"Built 3 SQL dashboards in 2025.",
			"Wrote docs.",
		]);
		rows[0]?.write(copy, "Analista de datos");
		rows[3]?.write(copy, "Escribí <documentos>.");
		expect(copy.basics.headline).toBe("Analista de datos");
		expect(copy.sections.experience.items[0]?.description).toBe(
			"<ul><li><p>Built 3 SQL dashboards in 2025.</p></li><li><p>Escribí &lt;documentos&gt;.</p></li></ul>",
		);
		expect(source.basics.headline).toBe("Data analyst");
	});

	it("says when a repeated paragraph can't be placed, and leaves it alone", () => {
		const twice = () => {
			const data = resume();
			const [job] = data.sections.experience.items;
			if (job) job.description = "<ul><li><p>Wrote docs.</p></li><li><p>Wrote docs.</p></li></ul>";
			return data;
		};
		const copy = twice();
		const row = translationRows(twice(), copy, labels, {}).at(-1);
		expect(row?.write(copy, "Redacté documentos.")).toBe(false);
		expect(copy.sections.experience.items[0]?.description).toBe(twice().sections.experience.items[0]?.description);
	});

	it("flags names, technologies and numbers that went missing", () => {
		const terms = protectedTerms(resume());
		expect(terms).toEqual(["Ada Example", "Northwind", "SQL"]);
		const line = "Built 3 SQL dashboards at Northwind in 2025.";
		expect(lostInTranslation(line, "Creé 3 paneles SQL en Northwind en 2025.", terms)).toEqual([]);
		expect(lostInTranslation(line, "Creé paneles en Northwind en 2024.", terms)).toEqual(["SQL", "3", "2025"]);
		expect(lostInTranslation("In 2025 and 3 more", "في ٢٠٢٥ و ٣", terms)).toEqual([]);
	});
});
