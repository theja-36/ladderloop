import type { EvaluationContext, ListingFacts } from "./filter";
import type { DbOrTx } from "@reactive-resume/db/client";
import type {
	Coverage,
	ListingQuery,
	ListingSearchResult,
	DismissReason,
	EmployerPreference,
	EmployerPreferenceKind,
	ListingUserState,
	ListingView,
	SourceHealth,
	RegisterCheck,
	SponsorRegisterMatch,
	SavedSearchNotify,
} from "@reactive-resume/schema/listings";
import type z from "zod";
import { ORPCError } from "@orpc/client";
import { and, asc, count, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { canFetchFrom, getJobSource, type TermsRevision, withTerms } from "@reactive-resume/schema/job-sources";
import { listingSearchInputSchema } from "@reactive-resume/schema/listings";
import { generateId } from "@reactive-resume/utils/string";
import { findTrackedPosting } from "../applications/duplicates";
import { applicationTransitionValues } from "../applications/lanes";
import { isCareerSchedulingEnabled } from "../career/runner";
import { careerService } from "../career/service";
import { lockUser } from "../documents/ownership";
import { findSponsorMatches, isListed, lookupKey, sponsorStatement } from "../sponsors/lookup";
import { explainMatch, profileToQuery } from "./explain";
import { evaluate, verdict } from "./filter";
import { pauseSource, resumeSource } from "./poll";
import { ensureSampleListings } from "./sample";
import { SAMPLE_REGISTER_NAME } from "./sample-data";
import { activeApprovals, activeTerms } from "./stored-approvals";
import { normalizeName } from "./text";

const PAGE_SIZE = 25;
const CANDIDATE_LIMIT = 1500;

type Input = z.output<typeof listingSearchInputSchema>;
type ListingRow = typeof tables.jobListing.$inferSelect;
type Candidate = {
	row: ListingRow;
	source: { id: string; label: string; adapter: string; registryId: string };
	userState: ListingUserState | null;
	stateReason: DismissReason | null;
	applicationId: string | null;
	applicationStatus: ListingView["applicationStatus"];
};

/** The person's followed and hidden employers, keyed by normalised name. Private to them. */
async function employerPrefs(userId: string): Promise<Map<string, EmployerPreferenceKind>> {
	const rows = await db
		.select({ norm: tables.employerPreference.employerNorm, kind: tables.employerPreference.kind })
		.from(tables.employerPreference)
		.where(eq(tables.employerPreference.userId, userId));
	return new Map(rows.map((row) => [row.norm, row.kind as EmployerPreferenceKind]));
}

const iso = (value: Date | null) => (value ? value.toISOString() : null);

type RunRow = typeof tables.jobSourceRun.$inferSelect;
/** `runs` is newest first. Summarises one source's last read and its last 24 hours. */
function runStats(runs: RunRow[], since: Date): Pick<SourceHealth, "lastRun" | "last24h"> {
	const latest = runs[0];
	const day = runs.filter((run) => run.startedAt >= since);
	return {
		lastRun: latest
			? {
					at: latest.startedAt.toISOString(),
					outcome: latest.outcome as NonNullable<SourceHealth["lastRun"]>["outcome"],
					reason: latest.reason,
					durationMs: latest.durationMs,
					entries: latest.entries,
					parsed: latest.parsed,
				}
			: null,
		last24h: {
			runs: day.length,
			failures: day.filter((run) => run.outcome === "error" || run.outcome === "quarantined").length,
			quarantined: day.filter((run) => run.outcome === "quarantined").length,
			avgDurationMs: day.length ? Math.round(day.reduce((total, run) => total + run.durationMs, 0) / day.length) : null,
			bytes: day.reduce((total, run) => total + (run.bytes ?? 0), 0),
		},
	};
}

function factsOf(row: ListingRow): ListingFacts {
	return {
		sourceId: row.sourceId,
		title: row.title,
		company: row.company,
		kind: row.kind === "internship" ? "internship" : "job",
		country: row.country,
		city: row.city,
		locations: row.locations,
		arrangement: row.arrangement as ListingFacts["arrangement"],
		employmentType: row.employmentType as ListingFacts["employmentType"],
		team: row.team,
		description: row.description,
		skills: row.skills,
		salary: row.salary,
		postedAt: row.postedAt,
		deadline: row.deadline,
		internship: row.internship,
		sponsorship: row.sponsorship,
		firstSeenAt: row.firstSeenAt,
	};
}

const sampleVisible = () => (env.FLAG_ENABLE_SAMPLE_LISTINGS ? undefined : eq(tables.jobListing.isSample, false));
const registerVisible = () =>
	env.FLAG_ENABLE_SAMPLE_LISTINGS ? undefined : ne(tables.sponsorRegisterEntry.registerName, SAMPLE_REGISTER_NAME);

/** What the imported registers say about these employers, per market (rules: features/sponsors/lookup.ts). */
const registerLookup = (companies: { country: string | null; company: string }[], includePossible: boolean) =>
	findSponsorMatches(companies, { includeClose: includePossible });

type Lookup = Awaited<ReturnType<typeof registerLookup>>;
function contextFor(row: ListingRow, lookup: Lookup, now: Date): EvaluationContext {
	const register = row.country ? lookup.markets.get(row.country) : undefined;
	if (!row.country || !register) return { now, register: "no-register" };
	const found = lookup.matches.get(lookupKey(row.country, row.company));
	return {
		now,
		register: isListed(found) ? "registered" : "not-listed",
		registerNote: sponsorStatement({
			market: row.country,
			registerName: register.registerName,
			registerDate: register.registerDate,
			found,
		}),
	};
}

async function userSkills(userId: string): Promise<string[]> {
	const rows = await db
		.select({ text: tables.careerFact.text })
		.from(tables.careerFact)
		.where(
			and(
				eq(tables.careerFact.userId, userId),
				eq(tables.careerFact.category, "skill"),
				isNull(tables.careerFact.applicationId),
				sql`${tables.careerFact.status} <> 'forgotten'`,
			),
		)
		.limit(200);
	return rows.map((row) => row.text);
}

function candidateQuery(userId: string) {
	return (
		db
			.select({
				row: tables.jobListing,
				source: {
					id: tables.jobSource.id,
					label: tables.jobSource.label,
					adapter: tables.jobSource.adapter,
					registryId: tables.jobSource.registryId,
				},
				userState: tables.jobListingState.state,
				stateReason: tables.jobListingState.reason,
				applicationId: tables.jobListingState.applicationId,
				applicationStatus: tables.application.status,
			})
			.from(tables.jobListing)
			.innerJoin(tables.jobSource, eq(tables.jobSource.id, tables.jobListing.sourceId))
			.leftJoin(
				tables.jobListingState,
				and(eq(tables.jobListingState.listingId, tables.jobListing.id), eq(tables.jobListingState.userId, userId)),
			)
			// The application is read through its owner: another person's application never shows here.
			.leftJoin(
				tables.application,
				and(
					eq(tables.application.id, tables.jobListingState.applicationId),
					eq(tables.application.userId, userId),
					isNull(tables.application.trashedAt),
				),
			)
	);
}

/** The credit line to show with a source's listings: the newest terms edit, else the registry's. */
const attributionOf = (registryId: string, terms: Map<string, TermsRevision>) => {
	const entry = getJobSource(registryId);
	return entry ? (withTerms(entry, terms.get(registryId)).attribution ?? null) : null;
};

function toView(
	candidate: Candidate,
	extras: {
		explanation: ListingView["explanation"];
		alsoListedBy: ListingView["alsoListedBy"];
		registers: SponsorRegisterMatch[];
		earlierClosed: number;
		lastVisit: Date | null;
		employerPreference: EmployerPreferenceKind | null;
		/** The newest terms edits, for the source's credit line (D-088). */
		terms: Map<string, TermsRevision>;
	},
): ListingView {
	const { row } = candidate;
	return {
		id: row.id,
		title: row.title,
		company: row.company,
		kind: row.kind === "internship" ? "internship" : "job",
		country: row.country,
		city: row.city,
		locations: row.locations,
		arrangement: row.arrangement as ListingView["arrangement"],
		employmentType: row.employmentType as ListingView["employmentType"],
		team: row.team,
		description: row.description,
		skills: row.skills,
		salary: row.salary,
		postedAt: iso(row.postedAt),
		deadline: row.deadline,
		internship: row.internship,
		listingUrl: row.listingUrl,
		applyUrl: row.applyUrl,
		sponsorship: row.sponsorship,
		applicantCount: row.applicantCount,
		status: row.status === "closed" ? "closed" : "open",
		isSample: row.isSample,
		source: { ...candidate.source, attribution: attributionOf(candidate.source.registryId, extras.terms) },
		firstSeenAt: row.firstSeenAt.toISOString(),
		lastSeenAt: row.lastSeenAt.toISOString(),
		lastCheckedAt: row.lastCheckedAt.toISOString(),
		closedAt: iso(row.closedAt),
		alsoListedBy: extras.alsoListedBy,
		earlierClosed: extras.earlierClosed,
		userState: candidate.userState,
		dismissReason: candidate.userState === "dismissed" ? candidate.stateReason : null,
		employerPreference: extras.employerPreference,
		applicationId: candidate.applicationStatus ? candidate.applicationId : null,
		applicationStatus: candidate.applicationStatus ?? null,
		isNew: extras.lastVisit !== null && row.firstSeenAt.getTime() > extras.lastVisit.getTime(),
		explanation: extras.explanation,
		sponsorRegisters: extras.registers,
	};
}

async function alsoListed(rows: ListingRow[]): Promise<Map<string, ListingView["alsoListedBy"]>> {
	const keys = [...new Set(rows.map((row) => row.dedupeKey))];
	const result = new Map<string, ListingView["alsoListedBy"]>();
	if (!keys.length) return result;
	const others = await db
		.select({
			id: tables.jobListing.id,
			dedupeKey: tables.jobListing.dedupeKey,
			isSample: tables.jobListing.isSample,
			listingUrl: tables.jobListing.listingUrl,
			lastCheckedAt: tables.jobListing.lastCheckedAt,
			sourceLabel: tables.jobSource.label,
		})
		.from(tables.jobListing)
		.innerJoin(tables.jobSource, eq(tables.jobSource.id, tables.jobListing.sourceId))
		.where(and(inArray(tables.jobListing.dedupeKey, keys), eq(tables.jobListing.status, "open"), sampleVisible()));
	for (const row of rows) {
		result.set(
			row.id,
			others
				.filter((other) => other.dedupeKey === row.dedupeKey && other.isSample === row.isSample && other.id !== row.id)
				.map((other) => ({
					sourceLabel: other.sourceLabel,
					listingUrl: other.listingUrl,
					lastCheckedAt: other.lastCheckedAt.toISOString(),
				})),
		);
	}
	return result;
}

/** Closed listings with the same key that were first seen before each row was. */
async function earlierClosed(rows: ListingRow[]): Promise<Map<string, number>> {
	const keys = [...new Set(rows.map((row) => row.dedupeKey))];
	if (!keys.length) return new Map();
	const closed = await db
		.select({
			id: tables.jobListing.id,
			dedupeKey: tables.jobListing.dedupeKey,
			isSample: tables.jobListing.isSample,
			firstSeenAt: tables.jobListing.firstSeenAt,
		})
		.from(tables.jobListing)
		.where(and(inArray(tables.jobListing.dedupeKey, keys), eq(tables.jobListing.status, "closed"), sampleVisible()));
	return new Map(
		rows.map((row) => [
			row.id,
			closed.filter(
				(other) =>
					other.dedupeKey === row.dedupeKey &&
					other.isSample === row.isSample &&
					other.id !== row.id &&
					other.firstSeenAt < row.firstSeenAt,
			).length,
		]),
	);
}

const matchCount = (checks: ReturnType<typeof evaluate>) => checks.filter((entry) => entry.result === "match").length;

async function createApplicationFromListing(tx: DbOrTx, userId: string, listingId: string, origin?: "autopilot") {
	const [found] = await tx
		.select({ row: tables.jobListing, registryId: tables.jobSource.registryId, label: tables.jobSource.label })
		.from(tables.jobListing)
		.innerJoin(tables.jobSource, eq(tables.jobSource.id, tables.jobListing.sourceId))
		.where(and(eq(tables.jobListing.id, listingId), sampleVisible()));
	if (!found) throw new ORPCError("NOT_FOUND");
	const { row } = found;
	const [state] = await tx
		.select()
		.from(tables.jobListingState)
		.where(and(eq(tables.jobListingState.userId, userId), eq(tables.jobListingState.listingId, listingId)));
	if (state?.applicationId) {
		const [existing] = await tx
			.select({ id: tables.application.id })
			.from(tables.application)
			.where(and(eq(tables.application.id, state.applicationId), eq(tables.application.userId, userId)));
		if (existing) return { applicationId: existing.id, created: false };
	}
	const duplicate = await findTrackedPosting(tx, userId, row.listingUrl);
	let applicationId = duplicate?.id;
	if (!applicationId) {
		applicationId = generateId();
		const { values } = await applicationTransitionValues(tx, userId, { status: "saved" });
		const salary = row.salary;
		await tx.insert(tables.application).values({
			id: applicationId,
			userId,
			company: row.company,
			role: row.title,
			location: row.locations[0] ?? ([row.city, row.country].filter(Boolean).join(", ") || null),
			sourceUrl: row.listingUrl,
			source: `${origin === "autopilot" ? "Autopilot" : "Discover"} · ${found.label}`,
			jobDescription: row.description,
			opportunityKind: row.kind === "internship" ? "internship" : "job",
			targetCountry: row.country,
			workArrangement: row.arrangement as typeof tables.application.$inferInsert.workArrangement,
			employmentType: row.employmentType as typeof tables.application.$inferInsert.employmentType,
			deadline: row.deadline,
			salaryDetail: salary
				? { min: salary.min, max: salary.max, currency: salary.currency, period: salary.period }
				: null,
			intake: {
				version: 1,
				method: "imported",
				sourceId: found.registryId,
				originalText: row.description.slice(0, 20_000) || null,
				originalTruncated: row.description.length > 20_000,
				capturedAt: new Date().toISOString(),
				urlStatus: "saved-not-fetched",
				...(origin ? { origin } : {}),
			},
			...values,
		});
	}
	await tx
		.insert(tables.jobListingState)
		.values({ userId, listingId, state: state?.state ?? "saved", applicationId })
		.onConflictDoUpdate({
			target: [tables.jobListingState.userId, tables.jobListingState.listingId],
			set: { applicationId, state: state?.state === "applied" ? "applied" : "saved", changedAt: new Date() },
		});
	return { applicationId, created: !duplicate };
}

export const listingService = {
	async search(userId: string, rawInput: unknown): Promise<ListingSearchResult> {
		const input: Input = listingSearchInputSchema.parse(rawInput);
		const now = new Date();
		await ensureSampleListings(now);
		const profile = await careerService.profile(userId);
		const profileQuery = profileToQuery(profile);
		const stateTab = input.tab === "saved" || input.tab === "dismissed" || input.tab === "applied" ? input.tab : null;
		const exclusions: ListingQuery = {
			...(profileQuery.excludeCompanies ? { excludeCompanies: profileQuery.excludeCompanies } : {}),
			...(profileQuery.excludeKeywords ? { excludeKeywords: profileQuery.excludeKeywords } : {}),
		};
		const query: ListingQuery = stateTab
			? input.query
			: input.tab === "for-you"
				? { ...profileQuery, ...input.query }
				: { ...exclusions, ...input.query };
		const policy = query.unknowns ?? profile.unknownsPolicy ?? "include";

		const [visit] = await db.select().from(tables.discoverVisit).where(eq(tables.discoverVisit.userId, userId));
		const lastVisit = visit?.lastVisitAt ?? null;
		const prefs = await employerPrefs(userId);
		const prefOf = (company: string) => prefs.get(normalizeName(company)) ?? null;

		const candidates = (await candidateQuery(userId)
			.where(
				and(
					sampleVisible(),
					stateTab
						? eq(tables.jobListingState.state, stateTab)
						: and(
								eq(tables.jobListing.status, "open"),
								or(isNull(tables.jobListingState.state), ne(tables.jobListingState.state, "dismissed")),
							),
					query.kind ? eq(tables.jobListing.kind, query.kind) : undefined,
					query.countries?.length
						? or(isNull(tables.jobListing.country), inArray(tables.jobListing.country, query.countries))
						: undefined,
				),
			)
			.orderBy(desc(tables.jobListing.firstSeenAt))
			.limit(CANDIDATE_LIMIT)) as unknown as Candidate[];

		const [{ live }] = (await db
			.select({ live: count() })
			.from(tables.jobListing)
			.where(and(eq(tables.jobListing.isSample, false), eq(tables.jobListing.status, "open")))) as [{ live: number }];

		const [{ visible }] = (await db
			.select({ visible: count() })
			.from(tables.jobListing)
			.where(and(eq(tables.jobListing.status, "open"), sampleVisible()))) as [{ visible: number }];

		const lookup = await registerLookup(
			candidates.map((entry) => ({ country: entry.row.country, company: entry.row.company })),
			false,
		);

		type Scored = { candidate: Candidate; matches: number; sortAt: number; contextual: EvaluationContext };
		const passing: Scored[] = [];
		let hiddenByUnknowns = 0;
		for (const candidate of candidates) {
			// A hidden employer stays out of every list except the person's own saved, applied and set-aside ones.
			if (!stateTab && prefOf(candidate.row.company) === "hide") continue;
			const facts = factsOf(candidate.row);
			const contextual = contextFor(candidate.row, lookup, now);
			const checks = evaluate(facts, query, contextual);
			if (!verdict(checks, policy).passes) {
				if (policy === "exclude" && verdict(checks, "include").passes) hiddenByUnknowns++;
				continue;
			}
			passing.push({
				candidate,
				matches: matchCount(checks),
				sortAt: (candidate.row.postedAt ?? candidate.row.firstSeenAt).getTime(),
				contextual,
			});
		}

		// Duplicate listings of one role are grouped on screen: the copy the person acted on, else the one with pay, leads.
		const groups = new Map<string, Scored[]>();
		for (const entry of passing) {
			// Sample and live copies of a role are never merged: a made-up listing must not stand in for a real one.
			const key = `${entry.candidate.row.isSample}|${entry.candidate.row.dedupeKey}`;
			groups.set(key, [...(groups.get(key) ?? []), entry]);
		}
		const leaders = [...groups.values()].map(
			(group) =>
				group.toSorted(
					(a, b) =>
						Number(Boolean(b.candidate.userState)) - Number(Boolean(a.candidate.userState)) ||
						Number(b.candidate.row.salary !== null) - Number(a.candidate.row.salary !== null) ||
						a.candidate.row.id.localeCompare(b.candidate.row.id),
				)[0] as Scored,
		);
		const followed = (entry: Scored) => Number(prefOf(entry.candidate.row.company) === "follow");
		leaders.sort((a, b) =>
			input.sort === "newest"
				? b.sortAt - a.sortAt
				: followed(b) - followed(a) || b.matches - a.matches || b.sortAt - a.sortAt,
		);

		const newSinceVisit = lastVisit
			? leaders.filter((entry) => entry.candidate.row.firstSeenAt.getTime() > lastVisit.getTime()).length
			: 0;
		const slice = leaders.slice(input.page * PAGE_SIZE, (input.page + 1) * PAGE_SIZE);
		const pageRows = slice.map((entry) => entry.candidate.row);
		const [alsoMap, closedMap, skills, pageLookup] = await Promise.all([
			alsoListed(pageRows),
			earlierClosed(pageRows),
			userSkills(userId),
			registerLookup(
				pageRows.map((row) => ({ country: row.country, company: row.company })),
				true,
			),
		]);
		const explainQuery: ListingQuery = { ...profileQuery };
		const terms = await activeTerms();
		const items = slice.map((entry) => {
			const row = entry.candidate.row;
			const contextual = contextFor(row, pageLookup, now);
			const registers = row.country ? (pageLookup.matches.get(lookupKey(row.country, row.company)) ?? []) : [];
			return toView(entry.candidate, {
				explanation: explainMatch(explainQuery, factsOf(row), contextual, skills),
				alsoListedBy: alsoMap.get(row.id) ?? [],
				earlierClosed: closedMap.get(row.id) ?? 0,
				registers,
				lastVisit,
				employerPreference: prefOf(row.company),
				terms,
			});
		});
		return {
			items,
			total: leaders.length,
			page: input.page,
			pageSize: PAGE_SIZE,
			hiddenByUnknowns,
			newSinceVisit,
			lastVisitAt: iso(lastVisit),
			hasSample: items.some((item) => item.isSample),
			liveListingCount: live,
			visibleOpenCount: visible,
			appliedQuery: query,
		};
	},

	async get(userId: string, id: string): Promise<ListingView> {
		const [candidate] = (await candidateQuery(userId)
			.where(and(eq(tables.jobListing.id, id), sampleVisible()))
			.limit(1)) as unknown as Candidate[];
		if (!candidate) throw new ORPCError("NOT_FOUND");
		const now = new Date();
		const [profile, skills, lookup, alsoMap, [visit], prefs, closedMap] = await Promise.all([
			careerService.profile(userId),
			userSkills(userId),
			registerLookup([{ country: candidate.row.country, company: candidate.row.company }], true),
			alsoListed([candidate.row]),
			db.select().from(tables.discoverVisit).where(eq(tables.discoverVisit.userId, userId)),
			employerPrefs(userId),
			earlierClosed([candidate.row]),
		]);
		const registers = candidate.row.country
			? (lookup.matches.get(lookupKey(candidate.row.country, candidate.row.company)) ?? [])
			: [];
		const terms = await activeTerms();
		return toView(candidate, {
			terms,
			explanation: explainMatch(
				profileToQuery(profile),
				factsOf(candidate.row),
				contextFor(candidate.row, lookup, now),
				skills,
			),
			alsoListedBy: alsoMap.get(id) ?? [],
			earlierClosed: closedMap.get(id) ?? 0,
			registers,
			lastVisit: visit?.lastVisitAt ?? null,
			employerPreference: prefs.get(normalizeName(candidate.row.company)) ?? null,
		});
	},

	/** The registers' view of one of your own applications' employers. Evidence about the employer only. */
	async registerCheck(userId: string, applicationId: string): Promise<RegisterCheck> {
		const [application] = await db
			.select({ company: tables.application.company, country: tables.application.targetCountry })
			.from(tables.application)
			.where(
				and(
					eq(tables.application.id, applicationId),
					eq(tables.application.userId, userId),
					isNull(tables.application.trashedAt),
				),
			);
		if (!application) throw new ORPCError("NOT_FOUND");
		const { country, company } = application;
		if (!country) return { country: null, registers: [], matches: [] };
		const [registers, lookup] = await Promise.all([
			db
				.select({
					registerName: tables.sponsorRegisterEntry.registerName,
					registerDate: sql<string | null>`max(${tables.sponsorRegisterEntry.registerDate})`,
				})
				.from(tables.sponsorRegisterEntry)
				.where(and(eq(tables.sponsorRegisterEntry.market, country), registerVisible()))
				.groupBy(tables.sponsorRegisterEntry.registerName),
			registerLookup([{ country, company }], true),
		]);
		return { country, registers, matches: lookup.matches.get(lookupKey(country, company)) ?? [] };
	},

	async setState(
		userId: string,
		listingId: string,
		state: ListingUserState | null,
		reason: DismissReason | null = null,
	) {
		const [listing] = await db
			.select({ id: tables.jobListing.id })
			.from(tables.jobListing)
			.where(and(eq(tables.jobListing.id, listingId), sampleVisible()));
		if (!listing) throw new ORPCError("NOT_FOUND");
		if (state === null) {
			await db
				.delete(tables.jobListingState)
				.where(and(eq(tables.jobListingState.userId, userId), eq(tables.jobListingState.listingId, listingId)));
			return { state: null };
		}
		await db
			.insert(tables.jobListingState)
			.values({ userId, listingId, state, reason: state === "dismissed" ? reason : null })
			.onConflictDoUpdate({
				target: [tables.jobListingState.userId, tables.jobListingState.listingId],
				set: { state, reason: state === "dismissed" ? reason : null, changedAt: new Date() },
			});
		return { state };
	},

	/** Follow or hide the employer of a listing, or clear the choice. The employer is read from the listing, never typed. */
	async setEmployerPreference(userId: string, listingId: string, kind: EmployerPreferenceKind | null) {
		const [listing] = await db
			.select({ company: tables.jobListing.company })
			.from(tables.jobListing)
			.where(and(eq(tables.jobListing.id, listingId), sampleVisible()));
		if (!listing) throw new ORPCError("NOT_FOUND");
		const employerNorm = normalizeName(listing.company);
		if (!employerNorm) throw new ORPCError("BAD_REQUEST", { message: "This listing has no employer name to follow." });
		if (kind === null) {
			await db
				.delete(tables.employerPreference)
				.where(
					and(eq(tables.employerPreference.userId, userId), eq(tables.employerPreference.employerNorm, employerNorm)),
				);
			return { kind: null };
		}
		await db
			.insert(tables.employerPreference)
			.values({ userId, employerNorm, label: listing.company.slice(0, 200), kind })
			.onConflictDoUpdate({
				target: [tables.employerPreference.userId, tables.employerPreference.employerNorm],
				set: { kind, label: listing.company.slice(0, 200) },
			});
		return { kind };
	},

	async listEmployerPreferences(userId: string): Promise<EmployerPreference[]> {
		const rows = await db
			.select()
			.from(tables.employerPreference)
			.where(eq(tables.employerPreference.userId, userId))
			.orderBy(asc(tables.employerPreference.label));
		return rows.map((row) => ({
			employerNorm: row.employerNorm,
			label: row.label,
			kind: row.kind as EmployerPreferenceKind,
		}));
	},

	async clearEmployerPreference(userId: string, employerNorm: string) {
		await db
			.delete(tables.employerPreference)
			.where(
				and(eq(tables.employerPreference.userId, userId), eq(tables.employerPreference.employerNorm, employerNorm)),
			);
		return { ok: true };
	},

	/** Creates the tracked application for a listing (existing model, D-022), or returns the one already made. */
	prepareApplication(userId: string, listingId: string) {
		return db.transaction(async (tx) => {
			await lockUser(tx, userId);
			return createApplicationFromListing(tx, userId, listingId);
		});
	},

	/**
	 * The same, inside a transaction the caller holds (and has locked the user in). `origin: "autopilot"` records that
	 * autopilot prepared the application: the source reads "Autopilot · ..." and the intake says so. Nothing is sent.
	 */
	prepareApplicationIn(tx: DbOrTx, userId: string, listingId: string, origin?: "autopilot") {
		return createApplicationFromListing(tx, userId, listingId, origin);
	},

	/**
	 * How one listing meets a query merged over the person's own setup, with what the listing says for each criterion.
	 * Used by autopilot to decide strength and to say why a listing was chosen. Null when the listing is not visible.
	 */
	async explainAgainst(userId: string, listingId: string, query: ListingQuery, now = new Date()) {
		const [candidate] = (await candidateQuery(userId)
			.where(and(eq(tables.jobListing.id, listingId), sampleVisible()))
			.limit(1)) as unknown as Candidate[];
		if (!candidate) return null;
		const [profile, skills, lookup] = await Promise.all([
			careerService.profile(userId),
			userSkills(userId),
			registerLookup([{ country: candidate.row.country, company: candidate.row.company }], false),
		]);
		const merged: ListingQuery = { ...profileToQuery(profile), ...query };
		return explainMatch(merged, factsOf(candidate.row), contextFor(candidate.row, lookup, now), skills);
	},

	async markVisit(userId: string) {
		await db
			.insert(tables.discoverVisit)
			.values({ userId, lastVisitAt: new Date() })
			.onConflictDoUpdate({ target: tables.discoverVisit.userId, set: { lastVisitAt: new Date() } });
		return { ok: true };
	},

	// ---- Saved searches ----

	async savedSearches(userId: string) {
		const rows = await db
			.select()
			.from(tables.savedSearch)
			.where(eq(tables.savedSearch.userId, userId))
			.orderBy(asc(tables.savedSearch.createdAt));
		return rows.map((row) => ({
			id: row.id,
			name: row.name,
			query: row.query,
			notify: row.notify as SavedSearchNotify,
			pausedAt: iso(row.pausedAt),
			lastRunAt: iso(row.lastRunAt),
			createdAt: row.createdAt.toISOString(),
		}));
	},
	createSavedSearch(userId: string, input: { name: string; query: ListingQuery; notify: SavedSearchNotify }) {
		return db.transaction(async (tx) => {
			await lockUser(tx, userId);
			const [{ total }] = (await tx
				.select({ total: count() })
				.from(tables.savedSearch)
				.where(eq(tables.savedSearch.userId, userId))) as [{ total: number }];
			if (total >= 20)
				throw new ORPCError("CONFLICT", { message: "You can keep up to 20 saved searches. Delete one first." });
			const [row] = await tx
				.insert(tables.savedSearch)
				.values({
					userId,
					name: input.name,
					query: input.query,
					notify: input.notify,
					...(input.notify === "instant" ? { instantSince: new Date() } : {}),
				})
				.returning();
			return { id: row?.id ?? "" };
		});
	},
	async updateSavedSearch(
		userId: string,
		id: string,
		patch: { name?: string | undefined; notify?: SavedSearchNotify | undefined; paused?: boolean | undefined },
	) {
		const [row] = await db
			.update(tables.savedSearch)
			.set({
				...(patch.name !== undefined ? { name: patch.name } : {}),
				...(patch.notify !== undefined ? { notify: patch.notify } : {}),
				// Choosing "instant" starts from now (or keeps the earlier start if it already was): old listings never alert.
				...(patch.notify === "instant"
					? {
							instantSince: sql`case when ${tables.savedSearch.notify} = 'instant' and ${tables.savedSearch.instantSince} is not null then ${tables.savedSearch.instantSince} else now() end`,
						}
					: {}),
				...(patch.paused !== undefined ? { pausedAt: patch.paused ? new Date() : null } : {}),
			})
			.where(and(eq(tables.savedSearch.id, id), eq(tables.savedSearch.userId, userId)))
			.returning({ id: tables.savedSearch.id });
		if (!row) throw new ORPCError("NOT_FOUND");
		return { id: row.id };
	},
	async deleteSavedSearch(userId: string, id: string) {
		const rows = await db
			.delete(tables.savedSearch)
			.where(and(eq(tables.savedSearch.id, id), eq(tables.savedSearch.userId, userId)))
			.returning({ id: tables.savedSearch.id });
		if (!rows.length) throw new ORPCError("NOT_FOUND");
		return { id };
	},

	// ---- Coverage ----

	async coverage(canManageSources = false): Promise<Coverage> {
		const now = new Date();
		await ensureSampleListings(now);
		const sources = await db.select().from(tables.jobSource).orderBy(asc(tables.jobSource.createdAt));
		const staleCutoff = new Date(now.getTime() - 14 * 24 * 3600 * 1000);
		const counts = await db
			.select({
				sourceId: tables.jobListing.sourceId,
				total: count(),
				open: sql<number>`count(*) filter (where ${tables.jobListing.status} = 'open')::integer`,
				staleOpen: sql<number>`count(*) filter (where ${tables.jobListing.status} = 'open' and ${lt(tables.jobListing.lastCheckedAt, staleCutoff)})::integer`,
				closed: sql<number>`count(*) filter (where ${tables.jobListing.status} = 'closed')::integer`,
			})
			.from(tables.jobListing)
			.groupBy(tables.jobListing.sourceId);
		const byCountry = await db
			.select({ country: tables.jobListing.country, total: count() })
			.from(tables.jobListing)
			.where(and(eq(tables.jobListing.isSample, false), eq(tables.jobListing.status, "open")))
			.groupBy(tables.jobListing.country);
		const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000);
		const recentRuns = await db
			.select()
			.from(tables.jobSourceRun)
			.where(gte(tables.jobSourceRun.startedAt, new Date(now.getTime() - 14 * 24 * 3600 * 1000)))
			.orderBy(desc(tables.jobSourceRun.startedAt));
		const staleLiveOpen =
			(
				await db
					.select({ total: count() })
					.from(tables.jobListing)
					.where(
						and(
							eq(tables.jobListing.isSample, false),
							eq(tables.jobListing.status, "open"),
							lt(tables.jobListing.lastCheckedAt, staleCutoff),
						),
					)
			)[0]?.total ?? 0;
		const registers = await db
			.select({
				market: tables.sponsorRegisterEntry.market,
				entries: count(),
				registerDate: sql<string | null>`max(${tables.sponsorRegisterEntry.registerDate})`,
			})
			.from(tables.sponsorRegisterEntry)
			.where(registerVisible())
			.groupBy(tables.sponsorRegisterEntry.market);
		const visible = sources.filter((source) => !source.isSample || env.FLAG_ENABLE_SAMPLE_LISTINGS);
		const approvals = await activeApprovals();
		const terms = await activeTerms();
		const health: SourceHealth[] = visible.map((source) => {
			const own = counts.find((entry) => entry.sourceId === source.id);
			const registry = getJobSource(source.registryId);
			const decision = canFetchFrom(
				source.registryId,
				env.FLAG_ENABLE_JOB_SOURCE_FETCH,
				approvals.get(source.registryId) ?? null,
				terms.get(source.registryId) ?? null,
			);
			const gate: SourceHealth["gate"] = source.isSample
				? "sample"
				: decision.allowed
					? "allowed"
					: decision.reason === "no-adapter" || registry?.technical.adapter === "none"
						? "no-adapter"
						: decision.reason === "operator-off"
							? "operator-off"
							: "not-approved";
			return {
				id: source.id,
				label: source.label,
				adapter: source.adapter,
				isSample: source.isSample,
				board: source.boardToken,
				gate,
				lastPolledAt: iso(source.lastPolledAt),
				lastStatus: source.lastStatus as SourceHealth["lastStatus"],
				nextPollAt: iso(source.nextPollAt),
				consecutiveFailures: source.consecutiveFailures,
				pausedAt: iso(source.pausedAt),
				listingCount: own?.total ?? 0,
				openCount: own?.open ?? 0,
				staleOpenCount: own?.staleOpen ?? 0,
				closedCount: own?.closed ?? 0,
				...runStats(
					recentRuns.filter((run) => run.sourceId === source.id),
					dayAgo,
				),
			};
		});
		const sampleTotal = env.FLAG_ENABLE_SAMPLE_LISTINGS
			? ((
					await db
						.select({ total: count() })
						.from(tables.jobListing)
						.where(and(eq(tables.jobListing.isSample, true), eq(tables.jobListing.status, "open")))
				)[0]?.total ?? 0)
			: 0;
		return {
			sources: health,
			liveByCountry: byCountry
				.filter((row) => row.country)
				.map((row) => ({ country: row.country ?? "", count: row.total })),
			liveTotal: byCountry.reduce((total, row) => total + row.total, 0),
			staleLiveOpen,
			sampleTotal,
			sampleEnabled: env.FLAG_ENABLE_SAMPLE_LISTINGS,
			fetchEnabled: env.FLAG_ENABLE_JOB_SOURCE_FETCH,
			schedulerEnabled: isCareerSchedulingEnabled() && Boolean(env.CRON_SECRET),
			canManageSources,
			registers: registers.map((row) => ({ market: row.market, entries: row.entries, registerDate: row.registerDate })),
		};
	},
	/** The `admin` role set by an operator in the database. Sources are shared, so only this role may change them. */
	async isOperator(userId: string): Promise<boolean> {
		const [row] = await db
			.select({ role: tables.user.role })
			.from(tables.user)
			.where(eq(tables.user.id, userId))
			.limit(1);
		return row?.role === "admin";
	},

	/**
	 * Operator action: pause or resume reading one live source. The sample source is never touched, and resuming only
	 * makes a source eligible again: the registry permission and operator switch are still checked on every read.
	 */
	async setSourcePaused(sourceId: string, paused: boolean): Promise<{ id: string; pausedAt: string | null }> {
		const [source] = await db.select().from(tables.jobSource).where(eq(tables.jobSource.id, sourceId)).limit(1);
		if (!source || source.isSample) throw new ORPCError("NOT_FOUND", { message: "That source isn't there." });
		if (paused) await pauseSource(sourceId);
		else await resumeSource(sourceId);
		const [after] = await db.select().from(tables.jobSource).where(eq(tables.jobSource.id, sourceId)).limit(1);
		return { id: sourceId, pausedAt: iso(after?.pausedAt ?? null) };
	},
};
