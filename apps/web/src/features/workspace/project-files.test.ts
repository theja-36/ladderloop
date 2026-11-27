import { describe, expect, it } from "vite-plus/test";
import { firstParagraph, projectSummary, readProjectFiles } from "./project-files";

const readme =
	"# Timetable\n\n![build](x.svg)\n\n```\nnot this\n```\nPlans a [week](https://example.invalid) of **classes**.\n\n- a list";

describe("project details from chosen files", () => {
	it("reads the first line of prose from a README", () => {
		expect(firstParagraph(readme)).toBe("Plans a week of classes.");
		expect(firstParagraph("# Only a title")).toBe("");
	});

	it("prefers the package's own description and says which files were not read", () => {
		const result = readProjectFiles([
			{ name: "README.md", text: readme },
			{
				name: "package.json",
				text: JSON.stringify({
					description: "A timetable planner",
					dependencies: { react: "1" },
					devDependencies: { typescript: "1", "@types/react": "1" },
				}),
			},
			{ name: "requirements.txt", text: "# pinned\nflask==3.0\n-r other.txt\n" },
			{ name: "photo.txt", text: "x" },
		]);
		expect(result.used).toEqual(["README.md", "package.json", "requirements.txt"]);
		expect(result.ignored).toEqual(["photo.txt"]);
		expect(result.fields).toEqual({
			description: "A timetable planner",
			languages: ["TypeScript", "Python"],
			topics: ["react", "typescript", "flask"],
			readme,
		});
	});

	it("survives a broken package file", () => {
		expect(readProjectFiles([{ name: "package.json", text: "{" }]).used).toEqual([]);
	});

	it("summarises only what was saved", () => {
		expect(
			projectSummary(
				{ name: "ada/timetable", description: "", languages: ["Go"], topics: [], readme },
				{ uses: "It uses", covers: "Topics:" },
			),
		).toBe("ada/timetable: Plans a week of classes. It uses Go.");
	});
});
