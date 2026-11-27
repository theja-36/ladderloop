/**
 * A private portfolio built from confirmed facts, chosen repositories and the person's own typing (D-052). It adds no
 * claim of its own and has no public address.
 */
import type { PortfolioData, PortfolioSection } from "@reactive-resume/schema/workspace";
import { ORPCError } from "@orpc/client";
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { portfolioDataSchema } from "@reactive-resume/schema/workspace";
import { generateId } from "@reactive-resume/utils/string";

/** Account-wide facts the person confirmed. Preferences are about what they want, not what they have done. */
const readFacts = (userId: string) =>
	db
		.select({ id: tables.careerFact.id, text: tables.careerFact.text, category: tables.careerFact.category })
		.from(tables.careerFact)
		.where(
			and(
				eq(tables.careerFact.userId, userId),
				eq(tables.careerFact.status, "active"),
				ne(tables.careerFact.category, "preference"),
				isNull(tables.careerFact.applicationId),
			),
		)
		.orderBy(asc(tables.careerFact.createdAt))
		.limit(300);

const readRepositories = (userId: string) =>
	db
		.select({
			id: tables.evidenceRepository.id,
			name: tables.evidenceRepository.name,
			url: tables.evidenceRepository.url,
			description: tables.evidenceRepository.description,
		})
		.from(tables.evidenceRepository)
		.where(eq(tables.evidenceRepository.userId, userId))
		.orderBy(asc(tables.evidenceRepository.name))
		.limit(100);

const SECTION_TITLES: [string, string][] = [
	["experience", "Experience"],
	["accomplishment", "Accomplishments"],
	["skill", "Skills"],
];

async function read(userId: string) {
	const [[row], facts, repositories] = await Promise.all([
		db.select().from(tables.portfolio).where(eq(tables.portfolio.userId, userId)),
		readFacts(userId),
		readRepositories(userId),
	]);
	const data = row
		? portfolioDataSchema.parse({
				title: row.title,
				headline: row.headline,
				about: row.about,
				template: row.template,
				sections: row.sections,
			})
		: null;
	return {
		portfolio: row && data ? { ...data, updatedAt: row.updatedAt.toISOString() } : null,
		facts,
		repositories,
	};
}

async function write(userId: string, data: PortfolioData) {
	await db
		.insert(tables.portfolio)
		.values({ userId, ...data })
		.onConflictDoUpdate({ target: tables.portfolio.userId, set: { ...data, updatedAt: new Date() } });
}

export const portfolioService = {
	read,

	/** Lays out exactly the chosen records. Headline and introduction stay empty for the person to write. */
	async generate(userId: string, input: { title: string; factIds: string[]; repositoryIds: string[] }) {
		const [facts, repositories] = await Promise.all([readFacts(userId), readRepositories(userId)]);
		const chosenFacts = facts.filter((fact) => input.factIds.includes(fact.id));
		const chosenRepositories = repositories.filter((repository) => input.repositoryIds.includes(repository.id));
		if (
			chosenFacts.length !== new Set(input.factIds).size ||
			chosenRepositories.length !== new Set(input.repositoryIds).size
		)
			throw new ORPCError("NOT_FOUND");

		const sections: PortfolioSection[] = [];
		const projects = chosenRepositories.map((repository) => ({
			id: generateId(),
			title: repository.name.slice(0, 160),
			text: repository.description,
			link: repository.url,
			source: { kind: "repository" as const, id: repository.id },
		}));
		if (projects.length) sections.push({ id: generateId(), title: "Projects", visible: true, items: projects });
		for (const [category, title] of SECTION_TITLES) {
			const items = chosenFacts
				.filter((fact) => fact.category === category)
				.slice(0, 40)
				.map((fact) => ({
					id: generateId(),
					title: "",
					text: fact.text,
					link: "",
					source: { kind: "fact" as const, id: fact.id },
				}));
			if (items.length) sections.push({ id: generateId(), title, visible: true, items });
		}
		await write(userId, { title: input.title, headline: "", about: "", template: "plain", sections });
		return read(userId);
	},

	/** An item may only claim to come from a record this person owns. */
	async save(userId: string, data: PortfolioData) {
		const [facts, repositories] = await Promise.all([readFacts(userId), readRepositories(userId)]);
		const owned = {
			fact: new Set(facts.map((fact) => fact.id)),
			repository: new Set(repositories.map((repository) => repository.id)),
		};
		await write(userId, {
			...data,
			sections: data.sections.map((section) => ({
				...section,
				items: section.items.map((item) =>
					item.source.kind !== "typed" && !owned[item.source.kind].has(item.source.id)
						? { ...item, source: { kind: "typed" as const, id: "" } }
						: item,
				),
			})),
		});
		return read(userId);
	},

	async delete(userId: string) {
		await db.delete(tables.portfolio).where(eq(tables.portfolio.userId, userId));
	},
};
