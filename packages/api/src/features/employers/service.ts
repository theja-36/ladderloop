/**
 * Employer pages are built from the listings this server has actually read. Counts mean "listings we hold", never how
 * many jobs an employer has, and no source says anything about a company's size or stage (D-055).
 */
import type { EmployerSummary } from "@reactive-resume/schema/workspace";
import { ORPCError } from "@orpc/client";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { normalizeName } from "../listings/text";

const LISTING_LIMIT = 20_000;
const EARLY_CAREER = /\b(?:intern|internship|graduate|junior|trainee|apprentice|apprenticeship|entry[- ]level)\b/i;

export const isEarlyCareer = (title: string, kind: string) => kind === "internship" || EARLY_CAREER.test(title);

function openListings() {
	const listing = tables.jobListing;
	return db
		.select({
			id: listing.id,
			title: listing.title,
			company: listing.company,
			kind: listing.kind,
			country: listing.country,
			city: listing.city,
			locations: listing.locations,
			deadline: listing.deadline,
			listingUrl: listing.listingUrl,
			lastCheckedAt: listing.lastCheckedAt,
			isSample: listing.isSample,
			source: tables.jobSource.label,
		})
		.from(listing)
		.innerJoin(tables.jobSource, eq(tables.jobSource.id, listing.sourceId))
		.where(and(eq(listing.status, "open"), env.FLAG_ENABLE_SAMPLE_LISTINGS ? undefined : eq(listing.isSample, false)))
		.orderBy(desc(listing.lastCheckedAt))
		.limit(LISTING_LIMIT);
}

type Listing = Awaited<ReturnType<typeof openListings>>[number];

function grouped(listings: Listing[]) {
	const groups = new Map<string, Listing[]>();
	for (const listing of listings) {
		const key = normalizeName(listing.company).slice(0, 200);
		if (!key) continue;
		const group = groups.get(key);
		if (group) group.push(listing);
		else groups.set(key, [listing]);
	}
	return groups;
}

async function personal(userId: string) {
	const [preferences, notes] = await Promise.all([
		db.select().from(tables.employerPreference).where(eq(tables.employerPreference.userId, userId)),
		db.select().from(tables.employerNote).where(eq(tables.employerNote.userId, userId)),
	]);
	return {
		preferences: new Map(preferences.map((row) => [row.employerNorm, row])),
		notes: new Map(notes.map((row) => [row.employerNorm, row])),
	};
}

type Personal = Awaited<ReturnType<typeof personal>>;

function summary(key: string, listings: Listing[], mine: Personal, fallbackName?: string): EmployerSummary {
	const note = mine.notes.get(key);
	const preference = mine.preferences.get(key);
	const checked = listings.map((listing) => listing.lastCheckedAt.getTime());
	return {
		key,
		name: listings[0]?.company ?? note?.label ?? preference?.label ?? fallbackName ?? key,
		openRoles: listings.length,
		earlyCareerRoles: listings.filter((listing) => isEarlyCareer(listing.title, listing.kind)).length,
		countries: [...new Set(listings.flatMap((listing) => (listing.country ? [listing.country] : [])))].sort(),
		sources: [...new Set(listings.map((listing) => listing.source))].sort(),
		lastCheckedAt: checked.length ? new Date(Math.max(...checked)).toISOString() : null,
		following: preference?.kind === "follow",
		isStartup: note?.isStartup ?? false,
		hasNote: Boolean(note?.note),
		isSample: listings.length > 0 && listings.every((listing) => listing.isSample),
	};
}

type Filter = { query: string; followingOnly: boolean; earlyCareerOnly: boolean; startupOnly: boolean };

async function applicationsFor(userId: string, key: string) {
	const rows = await db
		.select({
			id: tables.application.id,
			company: tables.application.company,
			role: tables.application.role,
			status: tables.application.status,
		})
		.from(tables.application)
		.where(and(eq(tables.application.userId, userId), isNull(tables.application.trashedAt)))
		.orderBy(desc(tables.application.updatedAt))
		.limit(500);
	return rows.filter((row) => normalizeName(row.company) === key);
}

/** The employer's name as some record this person can see spells it, or NOT_FOUND. */
async function knownName(userId: string, key: string) {
	const [listings, mine] = await Promise.all([openListings(), personal(userId)]);
	const group = grouped(listings).get(key) ?? [];
	const name =
		group[0]?.company ??
		mine.notes.get(key)?.label ??
		mine.preferences.get(key)?.label ??
		(await applicationsFor(userId, key))[0]?.company;
	if (!name) throw new ORPCError("NOT_FOUND");
	return { name, group, mine };
}

export const employerService = {
	async list(userId: string, filter: Filter) {
		const [listings, mine] = await Promise.all([openListings(), personal(userId)]);
		const groups = grouped(listings);
		const keys = new Set(groups.keys());
		const totalKnown = keys.size;
		// Employers the person follows or has written about stay visible with no open listing.
		for (const key of mine.notes.keys()) keys.add(key);
		for (const [key, row] of mine.preferences) if (row.kind === "follow") keys.add(key);
		const wanted = filter.query.toLowerCase();
		const employers = [...keys]
			.filter((key) => mine.preferences.get(key)?.kind !== "hide")
			.map((key) => summary(key, groups.get(key) ?? [], mine))
			.filter(
				(employer) =>
					(!wanted || employer.name.toLowerCase().includes(wanted)) &&
					(!filter.followingOnly || employer.following) &&
					(!filter.earlyCareerOnly || employer.earlyCareerRoles > 0) &&
					(!filter.startupOnly || employer.isStartup),
			)
			.sort(
				(a, b) =>
					Number(b.following) - Number(a.following) || b.openRoles - a.openRoles || a.name.localeCompare(b.name),
			)
			.slice(0, 200);
		return { employers, totalKnown };
	},

	async detail(userId: string, key: string) {
		const { name, group, mine } = await knownName(userId, key);
		return {
			...summary(key, group, mine, name),
			note: mine.notes.get(key)?.note ?? "",
			roles: group.slice(0, 100).map((listing) => ({
				id: listing.id,
				title: listing.title,
				// The country stays a code here so the screen can name it in the reader's language.
				place: listing.city || (listing.country ? "" : (listing.locations[0] ?? "")),
				country: listing.country,
				kind: listing.kind === "internship" ? ("internship" as const) : ("job" as const),
				deadline: listing.deadline,
				source: listing.source,
				lastCheckedAt: listing.lastCheckedAt.toISOString(),
				listingUrl: listing.listingUrl,
			})),
			applications: (await applicationsFor(userId, key)).map(({ company: _company, ...row }) => row),
		};
	},

	async saveNote(userId: string, input: { key: string; note: string; isStartup: boolean }) {
		const { name } = await knownName(userId, input.key);
		const note = tables.employerNote;
		if (!input.note && !input.isStartup) {
			await db.delete(note).where(and(eq(note.userId, userId), eq(note.employerNorm, input.key)));
			return;
		}
		await db
			.insert(note)
			.values({
				userId,
				employerNorm: input.key,
				label: name.slice(0, 200),
				note: input.note,
				isStartup: input.isStartup,
			})
			.onConflictDoUpdate({
				target: [note.userId, note.employerNorm],
				set: { note: input.note, isStartup: input.isStartup, updatedAt: new Date() },
			});
	},

	/** Following is the same choice Discover's listings make, so both places agree. */
	async setFollowing(userId: string, key: string, following: boolean) {
		const { name } = await knownName(userId, key);
		const preference = tables.employerPreference;
		const mine = and(eq(preference.userId, userId), eq(preference.employerNorm, key));
		if (!following) {
			await db.delete(preference).where(and(mine, eq(preference.kind, "follow")));
			return;
		}
		await db
			.insert(preference)
			.values({ userId, employerNorm: key, label: name.slice(0, 200), kind: "follow" })
			.onConflictDoUpdate({
				target: [preference.userId, preference.employerNorm],
				set: { kind: "follow", label: name.slice(0, 200) },
			});
	},
};
