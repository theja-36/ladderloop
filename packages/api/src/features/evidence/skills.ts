/**
 * What a repository's own words support. A listed language or topic says the project uses it; a README sentence is
 * quoted as it stands. Nothing here says who wrote the code, how well, or for an employer.
 */
export type SkillEvidence = { skill: string; from: "language" | "topic" | "readme"; quote: string };

const escapeRegex = (value: string) => value.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function repositorySkills(
	repository: { languages: string[]; topics: string[]; readme: string },
	ownSkills: string[],
): SkillEvidence[] {
	const out: SkillEvidence[] = [];
	const seen = new Set<string>();
	const add = (skill: string, from: SkillEvidence["from"], quote: string) => {
		const key = skill.toLowerCase();
		if (seen.has(key)) return;
		seen.add(key);
		out.push({ skill, from, quote: quote.slice(0, 240) });
	};
	for (const language of repository.languages) add(language, "language", language);
	for (const topic of repository.topics) add(topic, "topic", topic);
	const sentences = repository.readme
		.split(/\n+|(?<=[.!?])\s+/)
		.map((sentence) => sentence.replaceAll(/^[#>*\-\s]+/g, "").trim())
		.filter(Boolean);
	// Only the person's own skill list is looked for, so the README can't introduce skills they never claimed.
	for (const skill of ownSkills) {
		const name = skill.trim();
		if (name.length < 2 || name.length > 60) continue;
		const pattern = new RegExp(`(?<![\\p{L}\\p{N}+#])${escapeRegex(name)}(?![\\p{L}\\p{N}+#])`, "iu");
		const sentence = sentences.find((entry) => pattern.test(entry));
		if (sentence) add(name, "readme", sentence);
	}
	return out.slice(0, 40);
}
