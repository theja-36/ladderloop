/**
 * What the files of a project say about it, read in the browser from the files a person picks. Nothing is uploaded
 * until they review the fields and save. The files are untrusted text and are only ever shown, never run.
 */
export type ProjectFields = { description: string; languages: string[]; topics: string[]; readme: string };

export const PROJECT_FILE_ACCEPT = ".md,.markdown,.json,.txt,.toml,.mod";
export const MAX_PROJECT_FILE_BYTES = 500_000;

const unique = (values: string[]) => [...new Set(values.map((value) => value.trim()).filter(Boolean))];

/** The first paragraph that is prose: not a heading, badge, table, quote, list or code. */
export function firstParagraph(markdown: string): string {
	let code = false;
	const paragraph: string[] = [];
	for (const line of markdown.split(/\r?\n/)) {
		const text = line.trim();
		if (text.startsWith("```")) {
			code = !code;
			continue;
		}
		const prose = !code && text !== "" && !/^(#|!\[|\[!\[|<|\||>|[-*+]\s|\d+\.\s|=+$|-+$)/.test(text);
		if (prose) paragraph.push(text);
		else if (paragraph.length > 0) break;
	}
	return paragraph
		.join(" ")
		.replaceAll(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replaceAll(/[*_`]/g, "")
		.slice(0, 500);
}

const record = (value: unknown): Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

type Read = Partial<ProjectFields>;

function readPackageJson(text: string): Read {
	let parsed: Record<string, unknown>;
	try {
		parsed = record(JSON.parse(text));
	} catch {
		return {};
	}
	const dependencies = [...Object.keys(record(parsed.dependencies)), ...Object.keys(record(parsed.devDependencies))];
	const keywords = Array.isArray(parsed.keywords)
		? parsed.keywords.filter((entry): entry is string => typeof entry === "string")
		: [];
	return {
		description: typeof parsed.description === "string" ? parsed.description : "",
		languages: [dependencies.includes("typescript") ? "TypeScript" : "JavaScript"],
		topics: [...keywords, ...dependencies.filter((name) => !name.startsWith("@types/"))],
	};
}

const requirementNames = (text: string) =>
	text.split(/\r?\n/).flatMap((line) => /^([A-Za-z][A-Za-z0-9._-]*)/.exec(line.trim())?.[1] ?? []);

function readOne(name: string, text: string): Read {
	const file = name.toLowerCase();
	if (file === "package.json") return readPackageJson(text);
	if (/^requirements.*\.txt$/.test(file)) return { languages: ["Python"], topics: requirementNames(text) };
	if (file === "pyproject.toml") return { languages: ["Python"] };
	if (file === "cargo.toml") return { languages: ["Rust"] };
	if (file === "go.mod") return { languages: ["Go"] };
	if (/^readme(\.[a-z-]+)?\.(md|markdown|txt)$/.test(file))
		return { readme: text.slice(0, 8000), description: firstParagraph(text) };
	return {};
}

export function readProjectFiles(files: { name: string; text: string }[]) {
	const read = files.map((file) => ({ name: file.name, ...readOne(file.name, file.text) }));
	const used = read.filter((entry) => Object.keys(entry).length > 1);
	// A description written into the package file is the project's own summary; the README's first lines come second.
	const described = [...used].sort((a, b) => Number(Boolean(a.readme)) - Number(Boolean(b.readme)));
	return {
		used: used.map((entry) => entry.name),
		ignored: read.filter((entry) => Object.keys(entry).length === 1).map((entry) => entry.name),
		fields: {
			description: (described.find((entry) => entry.description)?.description ?? "").slice(0, 500),
			languages: unique(used.flatMap((entry) => entry.languages ?? []))
				.map((value) => value.slice(0, 40))
				.slice(0, 12),
			topics: unique(used.flatMap((entry) => entry.topics ?? []))
				.map((value) => value.slice(0, 50))
				.slice(0, 30),
			readme: used.find((entry) => entry.readme)?.readme ?? "",
		} satisfies ProjectFields,
	};
}

/** A short account of a project made only of what was saved about it. It says nothing about who did the work. */
export function projectSummary(
	project: { name: string; description: string; languages: string[]; topics: string[]; readme: string },
	words: { uses: string; covers: string },
): string {
	const about = project.description.trim() || firstParagraph(project.readme);
	const sentence = (text: string) => (text === "" || /[.!?]$/.test(text) ? text : `${text}.`);
	return [
		sentence(`${project.name}${about ? `: ${about}` : ""}`),
		project.languages.length > 0 ? sentence(`${words.uses} ${project.languages.slice(0, 5).join(", ")}`) : "",
		project.topics.length > 0 ? sentence(`${words.covers} ${project.topics.slice(0, 8).join(", ")}`) : "",
	]
		.filter(Boolean)
		.join(" ");
}
