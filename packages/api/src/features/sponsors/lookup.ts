import type { DbOrTx } from "@reactive-resume/db/client";
import type { SponsorRegisterMatch } from "@reactive-resume/schema/listings";
import type { SponsorLookupResult } from "@reactive-resume/schema/sponsors";
import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";
import { env } from "@reactive-resume/env/server";
import { matchSponsorNames, normalizeOrganisationName, sponsorNameKeys } from "@reactive-resume/utils/sponsor-name";
import { SAMPLE_REGISTER_NAME } from "../listings/sample-data";

/**
 * Sponsor register lookups (docs/external-dependencies.md, "Sponsor registers"). A register says an organisation holds
 * a licence. It never says that a job can be sponsored, and absence says nothing about the job either. The matching
 * rules live in `@reactive-resume/utils/sponsor-name`; this file reads the table and words the result.
 */

type Row = typeof tables.sponsorRegisterEntry.$inferSelect;
export type CompanyRef = { country: string | null; company: string };

const MAX_ROWS = 4000;
const MAX_LINES_PER_EMPLOYER = 6;

/** The word a person knows the register by. Unknown markets fall back to the register's own name. */
const REGISTER_LABEL: Record<string, string> = {
	GB: "UK register of licensed sponsors",
	US: "US Department of Labor's certified H-1B labor condition applications",
	NL: "Dutch IND public register of recognised sponsors (work)",
	IE: "Irish list of companies issued employment permits",
};
export const registerLabel = (market: string, registerName: string) =>
	REGISTER_LABEL[market] ?? `sponsor register "${registerName}"`;

const sampleExclusion = () =>
	env.FLAG_ENABLE_SAMPLE_LISTINGS ? undefined : ne(tables.sponsorRegisterEntry.registerName, SAMPLE_REGISTER_NAME);

export const lookupKey = (country: string, company: string) => `${country}|${normalizeOrganisationName(company)}`;

function toMatch(row: Row, rule: SponsorRegisterMatch["rule"]): SponsorRegisterMatch {
	return {
		market: row.market,
		registerName: row.registerName,
		organisation: row.organisation,
		route: row.route,
		rating: row.rating,
		registerDate: row.registerDate,
		sourceUrl: row.sourceUrl,
		match: rule === "compact" ? "possible" : "exact",
		rule,
		town: row.town,
		county: row.county,
	};
}

export type RegisterLookup = {
	/** The registers held, by market. A listing in another market has nothing to be looked up in. */
	markets: Map<string, { registerName: string; registerDate: string | null; sourceUrl: string }>;
	/** Lines found per employer, keyed by `lookupKey`. */
	matches: Map<string, SponsorRegisterMatch[]>;
};

/** The registers imported, by market (the most recent when one market holds several). */
export async function heldRegisters(client: DbOrTx = db): Promise<RegisterLookup["markets"]> {
	const rows = await client
		.select({
			market: tables.sponsorRegisterEntry.market,
			registerName: tables.sponsorRegisterEntry.registerName,
			registerDate: sql<string | null>`max(${tables.sponsorRegisterEntry.registerDate})`,
			sourceUrl: sql<string>`max(${tables.sponsorRegisterEntry.sourceUrl})`,
		})
		.from(tables.sponsorRegisterEntry)
		.where(sampleExclusion())
		.groupBy(tables.sponsorRegisterEntry.market, tables.sponsorRegisterEntry.registerName)
		.orderBy(sql`max(${tables.sponsorRegisterEntry.registerDate}) desc nulls last`);
	// The newest register per market wins; a later row never overwrites an earlier, newer one.
	const markets: RegisterLookup["markets"] = new Map();
	for (const row of rows) if (!markets.has(row.market)) markets.set(row.market, row);
	return markets;
}

/**
 * What the registers say about these employers. `includeClose` adds the compact (spacing-only) matches, which are
 * shown as something to check and never count as listed.
 */
export async function findSponsorMatches(
	companies: CompanyRef[],
	options: { includeClose: boolean },
	client: DbOrTx = db,
): Promise<RegisterLookup> {
	const markets = await heldRegisters(client);
	const matches = new Map<string, SponsorRegisterMatch[]>();
	const wanted = new Map<string, Map<string, ReturnType<typeof sponsorNameKeys>>>();
	for (const { country, company } of companies) {
		if (!country || !markets.has(country)) continue;
		const keys = sponsorNameKeys(company);
		if (!keys.norm) continue;
		const forMarket = wanted.get(country) ?? new Map();
		forMarket.set(keys.norm, keys);
		wanted.set(country, forMarket);
	}
	for (const [market, byNorm] of wanted) {
		const all = [...byNorm.values()];
		const norms = all.map((keys) => keys.norm);
		const tokenKeys = all.map((keys) => keys.tokenKey).filter(Boolean);
		const compactKeys = options.includeClose ? all.map((keys) => keys.compactKey).filter(Boolean) : [];
		const rows = await client
			.select()
			.from(tables.sponsorRegisterEntry)
			.where(
				and(
					eq(tables.sponsorRegisterEntry.market, market),
					sampleExclusion(),
					or(
						inArray(tables.sponsorRegisterEntry.organisationNorm, norms),
						tokenKeys.length ? inArray(tables.sponsorRegisterEntry.organisationTokenKey, tokenKeys) : undefined,
						compactKeys.length ? inArray(tables.sponsorRegisterEntry.organisationCompactKey, compactKeys) : undefined,
					),
				),
			)
			.orderBy(tables.sponsorRegisterEntry.organisation, tables.sponsorRegisterEntry.route)
			.limit(MAX_ROWS);
		for (const row of rows) {
			const rowKeys = {
				norm: row.organisationNorm,
				tokenKey: row.organisationTokenKey,
				compactKey: row.organisationCompactKey,
			};
			for (const wantedKeys of all) {
				const rule = matchSponsorNames(wantedKeys, rowKeys);
				if (!rule || (rule === "compact" && !options.includeClose)) continue;
				const key = `${market}|${wantedKeys.norm}`;
				const found = matches.get(key) ?? [];
				found.push(toMatch(row, rule));
				matches.set(key, found);
			}
		}
	}
	// One employer, one rule: the strongest that found anything, so a loose spelling never sits beside an exact line.
	const order = { exact: 0, "token-set": 1, compact: 2 } as const;
	for (const [key, found] of matches) {
		const best = Math.min(...found.map((entry) => order[entry.rule]));
		matches.set(key, found.filter((entry) => order[entry.rule] === best).slice(0, MAX_LINES_PER_EMPLOYER));
	}
	return { markets, matches };
}

/** Listed means the exact or token-set rule found the employer. A compact match is a name to check, not a listing. */
export const isListed = (found: SponsorRegisterMatch[] | undefined) =>
	Boolean(found?.some((entry) => entry.rule === "exact" || entry.rule === "token-set"));

const ratingText = (rating: string | null) => {
	const grade = rating && /\b([AB])\b/i.exec(rating)?.[1];
	return grade ? `${grade.toUpperCase()}-rated` : null;
};

const lineText = (entry: SponsorRegisterMatch) =>
	[
		entry.market === "US"
			? `certified ${entry.route ?? "H-1B"} labor condition application`
			: entry.market === "IE"
				? entry.route
					? `${entry.route} employment permits issued`
					: "employment permits issued"
				: entry.market === "NL"
					? "recognised sponsor for work and highly skilled migrants"
					: entry.route
						? `${entry.route} route`
						: "licensed sponsor",
		ratingText(entry.rating),
		entry.town ? `in ${entry.town}` : null,
	]
		.filter(Boolean)
		.join(", ");

const WARNING = "Being on the register does not mean this job can be sponsored; ask the employer.";

/**
 * The words shown to a person. Says where the fact comes from (the register, never the posting), what was matched and
 * what it does not mean. Never says that a job sponsors a visa.
 */
export function sponsorStatement(input: {
	market: string;
	registerName: string;
	registerDate: string | null;
	found: SponsorRegisterMatch[] | undefined;
}): string {
	const label = registerLabel(input.market, input.registerName);
	const found = input.found ?? [];
	const first = found[0];
	if (!first) {
		const date = input.registerDate ? ` (register dated ${input.registerDate})` : "";
		return `No organisation with this name was found on the ${label}${date}. It may be written differently there. This says nothing about whether the job can be sponsored.`;
	}
	const lines = [...new Set(found.map(lineText))].join("; ");
	const warning =
		input.market === "US"
			? "A certified labor condition application is not a visa approval and says nothing about this job; ask the employer."
			: input.market === "IE"
				? "Permits issued to an employer before say nothing about this job or whether it will support a permit now; ask the employer."
				: WARNING;
	if (first.rule === "exact") return `The ${label} lists an organisation with this name: ${lines}. ${warning}`;
	if (first.rule === "token-set")
		return `The ${label} lists an organisation with the same words in a different order (${first.organisation}): ${lines}. Check it is the same employer. ${warning}`;
	return `The ${label} lists an organisation with a similarly spelled name (${first.organisation}): ${lines}. This may be a different employer; check before relying on it. ${warning}`;
}

const emptyResult = (country: string, statement: string): SponsorLookupResult => ({
	country,
	registerAvailable: false,
	registerName: null,
	registerDate: null,
	sourceUrl: null,
	rule: null,
	listed: false,
	entries: [],
	statement,
});

/** `sponsors.lookup`: one company name against one country's register. */
export async function lookupSponsor(company: string, country: string): Promise<SponsorLookupResult> {
	const { markets, matches } = await findSponsorMatches([{ country, company }], { includeClose: true });
	const register = markets.get(country);
	if (!register)
		return emptyResult(
			country,
			`No sponsor register has been imported for ${country}, so nothing can be said about this employer.`,
		);
	const found = matches.get(lookupKey(country, company));
	return {
		country,
		registerAvailable: true,
		registerName: register.registerName,
		registerDate: register.registerDate,
		sourceUrl: register.sourceUrl,
		rule: found?.[0]?.rule ?? null,
		listed: isListed(found),
		entries: (found ?? []).map((entry) => ({
			organisation: entry.organisation,
			town: entry.town,
			county: entry.county,
			route: entry.route,
			rating: entry.rating,
		})),
		statement: sponsorStatement({
			market: country,
			registerName: register.registerName,
			registerDate: register.registerDate,
			found,
		}),
	};
}

/** `sponsors.registers`: what is imported, so a screen can say how current the evidence is. */
export async function registerStatus() {
	const rows = await db
		.select({
			country: tables.sponsorRegisterEntry.market,
			registerName: tables.sponsorRegisterEntry.registerName,
			registerDate: sql<string | null>`max(${tables.sponsorRegisterEntry.registerDate})`,
			sourceUrl: sql<string>`max(${tables.sponsorRegisterEntry.sourceUrl})`,
			organisations: sql<number>`count(distinct ${tables.sponsorRegisterEntry.organisationNorm})::int`,
			lines: sql<number>`count(*)::int`,
			importedAt: sql<Date>`max(${tables.sponsorRegisterEntry.importedAt})`,
		})
		.from(tables.sponsorRegisterEntry)
		.where(sampleExclusion())
		.groupBy(tables.sponsorRegisterEntry.market, tables.sponsorRegisterEntry.registerName)
		.orderBy(tables.sponsorRegisterEntry.market);
	return rows.map((row) => ({ ...row, importedAt: new Date(row.importedAt).toISOString() }));
}
