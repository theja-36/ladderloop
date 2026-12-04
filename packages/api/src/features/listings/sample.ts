import { and, eq } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { sponsorNameKeys } from "@reactive-resume/utils/sponsor-name";
import {
	buildSampleListings,
	SAMPLE_REGISTER,
	SAMPLE_REGISTER_NAME,
	SAMPLE_REGISTRY_ID,
	SAMPLE_SOURCE_LABELS,
} from "./sample-data";
import { applyBoardRead } from "./store";

const REFRESH_AFTER_MS = 6 * 3600_000;

/**
 * Seeds the synthetic review listings when `FLAG_ENABLE_SAMPLE_LISTINGS` is on. Idempotent, refreshed at most every six
 * hours so relative dates stay plausible. It never touches the network and is never a registry source (D-033).
 */
export async function ensureSampleListings(now = new Date()): Promise<boolean> {
	if (!env.FLAG_ENABLE_SAMPLE_LISTINGS) return false;
	const existing = await db.select().from(tables.jobSource).where(eq(tables.jobSource.adapter, "sample"));
	const fresh =
		existing.length >= 2 &&
		existing.every((source) => source.lastPolledAt && now.getTime() - source.lastPolledAt.getTime() < REFRESH_AFTER_MS);
	if (fresh) return true;
	const all = buildSampleListings(now);
	await db.transaction(async (tx) => {
		for (const board of ["a", "b"] as const) {
			let [source] = await tx
				.select()
				.from(tables.jobSource)
				.where(and(eq(tables.jobSource.adapter, "sample"), eq(tables.jobSource.boardToken, board)));
			if (!source)
				[source] = await tx
					.insert(tables.jobSource)
					.values({
						adapter: "sample",
						boardToken: board,
						label: SAMPLE_SOURCE_LABELS[board],
						registryId: SAMPLE_REGISTRY_ID,
						isSample: true,
						pollIntervalSeconds: REFRESH_AFTER_MS / 1000,
						lastStatus: "ok",
					})
					.returning();
			if (!source) throw new Error("Could not create the sample source.");
			const feed = all.filter((entry) => entry.board === board);
			await applyBoardRead(
				tx,
				{ id: source.id, isSample: true },
				feed.map((entry) => entry.listing),
				true,
				now,
			);
			for (const entry of feed.filter((item) => item.closed))
				await tx
					.update(tables.jobListing)
					.set({ status: "closed", closedAt: new Date(now.getTime() - 3 * 86_400_000), missingPolls: 3 })
					.where(
						and(eq(tables.jobListing.sourceId, source.id), eq(tables.jobListing.externalId, entry.listing.externalId)),
					);
			await tx
				.update(tables.jobSource)
				.set({ lastPolledAt: now, lastStatus: "ok", nextPollAt: null })
				.where(eq(tables.jobSource.id, source.id));
		}
		await tx
			.delete(tables.sponsorRegisterEntry)
			.where(eq(tables.sponsorRegisterEntry.registerName, SAMPLE_REGISTER_NAME));
		await tx.insert(tables.sponsorRegisterEntry).values(
			SAMPLE_REGISTER.map((entry) => {
				const keys = sponsorNameKeys(entry.organisation);
				return {
					market: entry.market,
					registerName: SAMPLE_REGISTER_NAME,
					organisation: entry.organisation,
					organisationNorm: keys.norm,
					organisationTokenKey: keys.tokenKey,
					organisationCompactKey: keys.compactKey,
					route: entry.route,
					rating: entry.rating,
					sourceUrl: "https://sample.lol.invalid/register",
					registerDate: now.toISOString().slice(0, 10),
				};
			}),
		);
	});
	return true;
}
