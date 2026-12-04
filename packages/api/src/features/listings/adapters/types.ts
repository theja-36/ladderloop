import type { NormalizedListing } from "@reactive-resume/schema/listings";

/** One board: its token, and the name the operator gave it (used only where a feed omits the employer's name). */
export type Board = { token: string; label?: string };

export type AdapterId =
	| "greenhouse"
	| "lever"
	| "ashby"
	| "usajobs"
	| "himalayas"
	| "adzuna"
	| "reed"
	| "arbeitnow"
	| "jobicy"
	| "jobtech"
	| "recruitee"
	| "workable"
	| "apprenticeships"
	| "personio"
	| "smartrecruiters"
	| "nav"
	| "le-forem"
	| "nhs-jobs"
	| "jooble"
	| "sample";

export type SourceAdapter = {
	id: AdapterId;
	/** The registry entry whose approval gates fetching for this adapter. */
	registryId: string;
	/** Pure: a vendor payload to listings. Unknown or malformed entries are skipped, never thrown. */
	normalize(raw: unknown, board: Board): NormalizedListing[];
	/** The one HTTP request for a board. Only reached through the registry gates. */
	boardUrl(board: Board): string;
	/** How many entries the payload holds, or null when the container this adapter expects is missing (a changed feed). Used to catch a parse that quietly yields nothing. */
	countEntries(raw: unknown, board?: Board): number | null;
	/** Optional: whether a stored board token is one this adapter knows how to request. Absent means any valid token. */
	validBoard?(token: string): boolean;
	/** Optional: headers a source requires, built from operator-held credentials. Null means credentials are not configured, so nothing is fetched. */
	requestHeaders?(credentials: SourceCredentials): Record<string, string> | null;
	/** Optional: query parameters a source requires from operator-held credentials (Adzuna's app id and key). Null means not configured. */
	credentialQuery?(credentials: SourceCredentials): Record<string, string> | null;
	/** Optional: false when the payload says there are more results than it returned. An incomplete read closes nothing. */
	isComplete?(raw: unknown): boolean;
	/** Optional: the feed's format. XML bodies reach `normalize` as an element tree (`../xml`). Default JSON. */
	format?: "json" | "xml";
	/** Optional: a second request per new listing, for sources whose list omits the job text (`../details`). */
	details?: {
		/** At most this many detail requests in one read; the rest wait for a later read. */
		maxPerRead: number;
		url(listing: NormalizedListing, board: Board): string | null;
		/** The listing completed from the detail payload, or null when the payload is unusable. */
		merge(listing: NormalizedListing, raw: unknown): NormalizedListing | null;
		/** The fields `merge` fills. A stored listing keeps its stored values for these, so it costs no request. */
		provides: readonly DetailField[];
	};
	/**
	 * Optional, for change logs rather than lists (NAV): headers that start the read at a recent point in the log. When
	 * present, the stored validators are not sent. Such a feed is never complete, so absence closes nothing.
	 */
	windowHeaders?(now: Date): Record<string, string>;
	/** Optional: the ids the payload says are no longer open (NAV's INACTIVE entries). Stored ones are closed. */
	closedIds?(raw: unknown, board: Board): string[];
	/** Optional: a JSON body; when present the board is read with POST (Jooble's search). */
	requestBody?(board: Board): unknown;
	/** Optional: the board URL with an operator key in its path (Jooble). Null means not configured. Never stored or logged. */
	credentialUrl?(url: string, credentials: SourceCredentials): string | null;
};

export type DetailField =
	| "description"
	| "listingUrl"
	| "applyUrl"
	| "sponsorship"
	| "postedAt"
	| "expiresAt"
	| "employmentType"
	| "deadline";

/** Operator-held credentials, read from the deployment's environment. Never stored in the database or logged. */
export type SourceCredentials = {
	usajobsApiKey?: string | undefined;
	usajobsContactEmail?: string | undefined;
	adzunaAppId?: string | undefined;
	adzunaAppKey?: string | undefined;
	reedApiKey?: string | undefined;
	apprenticeshipsApiKey?: string | undefined;
	navToken?: string | undefined;
	/** `uk=KEY,de=KEY`: one Jooble key per country site. */
	joobleApiKeys?: string | undefined;
};

export const asRecord = (value: unknown): Record<string, unknown> | null =>
	typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
export const asString = (value: unknown, max = 2000): string | null =>
	typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
export const asNumber = (value: unknown): number | null =>
	typeof value === "number" && Number.isFinite(value) ? value : null;
export const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export function asIso(value: unknown): string | null {
	const text = asString(value, 64);
	if (!text) return null;
	const time = Date.parse(text);
	return Number.isFinite(time) ? new Date(time).toISOString() : null;
}
export function asHttpUrl(value: unknown): string | null {
	const text = asString(value);
	if (!text) return null;
	try {
		const url = new URL(text);
		return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
	} catch {
		return null;
	}
}
export const looksLikeInternship = (...texts: (string | null | undefined)[]) =>
	texts.some((text) => text && /\b(intern|internship|placement|co-?op)\b/i.test(text));
