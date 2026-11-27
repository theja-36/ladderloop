import { describe, expect, it } from "vite-plus/test";
import { applyTo, collectPassages, readTarget } from "@reactive-resume/resume/proposals";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { factProposal, placesFor } from "./places";

const labels = {
	includeEmpty: true,
	summary: "Summary",
	sectionTitle: (id: string) => id,
	entryTitle: (_: string, entry: Record<string, unknown>) => String(entry.company ?? entry.name ?? ""),
	bullet: (n: number) => `bullet ${n}`,
	paragraph: (n: number) => `paragraph ${n}`,
};

function resume(description: string) {
	const data = structuredClone(defaultResumeData);
	data.sections.experience.items.push({ id: "job", hidden: false, company: "Studio", description } as never);
	return data;
}

const places = (data: ReturnType<typeof resume>) =>
	placesFor(collectPassages(data, labels), (passage) => readTarget(data, passage.target));

describe("adding a fact to an entry", () => {
	it("offers one place per entry and appends the person's words after its last bullet", () => {
		const data = resume("<ul><li><p>Ran reports</p></li><li><p>Wrote docs</p></li></ul>");
		const [place, ...rest] = places(data);
		expect(rest).toEqual([]);
		expect(place?.label).toBe("experience › Studio");
		if (!place) return;
		const proposal = factProposal({ factId: "f", text: "I built <SQL> dashboards", place, why: "why" });
		expect(proposal && applyTo(place.value, proposal)).toBe(
			"<ul><li><p>Ran reports</p></li><li><p>Wrote docs</p></li><li><p>I built &lt;SQL&gt; dashboards</p></li></ul>",
		);
		expect(proposal?.evidence).toEqual([{ kind: "fact", id: "f" }]);
	});

	it("writes into an entry that has no description yet", () => {
		const [place] = places(resume(""));
		if (!place) throw new Error("no place");
		const proposal = factProposal({ factId: "f", text: "I tutored", place, why: "why" });
		expect(proposal && applyTo(place.value, proposal)).toBe("<p>I tutored</p>");
	});
});
