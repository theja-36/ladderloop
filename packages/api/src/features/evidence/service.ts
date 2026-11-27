import type { EvidenceRepository } from "@reactive-resume/schema/workspace";
import { ORPCError } from "@orpc/client";
import { and, asc, count, eq, isNull, ne } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { readGithubRepository, repositoryPath } from "./github";
import { repositorySkills } from "./skills";

const MAX_REPOSITORIES = 50;

type Row = typeof tables.evidenceRepository.$inferSelect;
type Fields = { description: string; languages: string[]; topics: string[]; readme: string };

async function ownSkills(userId: string) {
	const rows = await db
		.select({ text: tables.careerFact.text })
		.from(tables.careerFact)
		.where(
			and(
				eq(tables.careerFact.userId, userId),
				eq(tables.careerFact.category, "skill"),
				ne(tables.careerFact.status, "forgotten"),
				isNull(tables.careerFact.applicationId),
			),
		)
		.limit(200);
	return rows.map((row) => row.text);
}

const view = (row: Row, skills: string[]): EvidenceRepository => ({
	id: row.id,
	url: row.url,
	name: row.name,
	description: row.description,
	languages: row.languages,
	topics: row.topics,
	readme: row.readme,
	source: row.source === "github-api" || row.source === "files" ? row.source : "typed",
	readAt: row.readAt?.toISOString() ?? null,
	updatedAt: row.updatedAt.toISOString(),
	skills: repositorySkills(row, skills),
});

async function upsert(userId: string, url: string, fields: Fields, source: EvidenceRepository["source"], now: Date) {
	const path = repositoryPath(url);
	const address = `https://github.com/${path}`;
	const table = tables.evidenceRepository;
	const [existing] = await db
		.select({ id: table.id })
		.from(table)
		.where(and(eq(table.userId, userId), eq(table.url, address)));
	if (!existing) {
		const [held] = await db.select({ total: count() }).from(table).where(eq(table.userId, userId));
		if ((held?.total ?? 0) >= MAX_REPOSITORIES)
			throw new ORPCError("BAD_REQUEST", { message: `You can keep up to ${MAX_REPOSITORIES} repositories.` });
	}
	const values = { ...fields, source, readAt: source === "github-api" ? now : null };
	const [row] = await db
		.insert(table)
		.values({ userId, url: address, name: path, ...values })
		.onConflictDoUpdate({ target: [table.userId, table.url], set: { ...values, updatedAt: now } })
		.returning();
	if (!row) throw new ORPCError("INTERNAL_SERVER_ERROR");
	return view(row, await ownSkills(userId));
}

export const evidenceService = {
	async overview(userId: string) {
		const [rows, skills] = await Promise.all([
			db
				.select()
				.from(tables.evidenceRepository)
				.where(eq(tables.evidenceRepository.userId, userId))
				.orderBy(asc(tables.evidenceRepository.name)),
			ownSkills(userId),
		]);
		return { repositories: rows.map((row) => view(row, skills)), readerAvailable: env.FLAG_ENABLE_GITHUB_READ };
	},

	save: (userId: string, input: Fields & { url: string; source?: "typed" | "files" }, now = new Date()) => {
		const { url, source = "typed", ...fields } = input;
		return upsert(userId, url, fields, source, now);
	},

	async readFromGithub(userId: string, url: string, fetcher: typeof fetch = fetch, now = new Date()) {
		if (!env.FLAG_ENABLE_GITHUB_READ)
			throw new ORPCError("FORBIDDEN", { message: "Reading GitHub isn't switched on for this server." });
		return upsert(userId, url, await readGithubRepository(url, fetcher), "github-api", now);
	},

	async delete(userId: string, id: string) {
		const removed = await db
			.delete(tables.evidenceRepository)
			.where(and(eq(tables.evidenceRepository.id, id), eq(tables.evidenceRepository.userId, userId)))
			.returning({ id: tables.evidenceRepository.id });
		if (!removed.length) throw new ORPCError("NOT_FOUND");
	},
};
