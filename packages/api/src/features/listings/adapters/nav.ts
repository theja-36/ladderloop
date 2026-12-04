import type { Board, SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asRecord, asString, looksLikeInternship } from "./types";

/**
 * NAV's job feed for Norway, arbeidsplassen.no (navikt.github.io/pam-stilling-feed, read 2026-12-04; shapes checked
 * against the feed with NAV's published test token the same day). Every request carries the operator's token as
 * `Authorization: Bearer` (`NAV_API_TOKEN`; a production token comes from NAV by email, with written agreement to the
 * terms at arbeidsplassen.nav.no/vilkar-api).
 *
 * The feed is a change log, not a list: `GET /api/v1/feed` with `If-Modified-Since` returns a page of up to 1,000
 * changes from that time (`items[]` with `_feed_entry { uuid, status, title, businessName, municipal }`), oldest first,
 * and an ad can appear several times (the last entry is its current state). So each read starts 12 hours back, never
 * closes by absence, and closes only the ads the log marks INACTIVE. The feed entry carries no job text: each new ad
 * gets one call to its `url` (`/api/v1/feedentry/{uuid}`, the ad under `ad_content`), at most 20 per read. The ad's
 * contact list (names, emails, phone numbers) is never read.
 *
 * A "board" filters the log, since all of Norway is far more than 20 new ads a read: `alle` (every ad, slow to fill),
 * a title keyword such as `utvikler`, or either with a municipality: `utvikler.oslo`, `alle.bergen`. Board tokens are
 * plain letters, so æ, ø and å are written ae, o and a (`sjafor` finds "Sjåfør", `tromso` is Tromsø).
 */
const API = "https://pam-stilling-feed.nav.no";
const AD_PAGE = "https://arbeidsplassen.nav.no/stillinger/stilling/";
const BOARD = /^([a-z0-9][a-z0-9-]{0,50})(?:\.([a-z0-9][a-z0-9-]{0,40}))?$/;
const WINDOW_HOURS = 12;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function navBoard(token: string) {
	const match = BOARD.exec(token);
	if (!match) return null;
	const keyword = match[1] === "alle" ? null : (match[1] ?? "").replaceAll("-", " ");
	return { keyword, place: match[2]?.replaceAll("-", " ") ?? null };
}

/** Each ad's latest entry on the page, in page order of that latest entry. */
function latestEntries(raw: unknown) {
	const latest = new Map<string, Record<string, unknown>>();
	for (const item of asArray(asRecord(raw)?.items)) {
		const entry = asRecord(asRecord(item)?._feed_entry);
		const uuid = asString(entry?.uuid, 60)?.toLowerCase();
		if (!entry || !uuid || !UUID.test(uuid)) continue;
		latest.delete(uuid);
		latest.set(uuid, entry);
	}
	return latest;
}

/** Lower case, with æ, ø and å spelled plainly, as board tokens are written. */
const plain = (value: string) =>
	value.toLocaleLowerCase("nb").replaceAll("æ", "ae").replaceAll("ø", "o").replaceAll("å", "a");

const matches = (entry: Record<string, unknown>, board: Board | undefined) => {
	const filter = board ? navBoard(board.token) : null;
	if (!filter) return board === undefined;
	const title = plain(asString(entry.title, 300) ?? "");
	const place = plain(asString(entry.municipal, 120) ?? "");
	return (!filter.keyword || title.includes(filter.keyword)) && (!filter.place || place === filter.place);
};

/** "STAVANGER" or "NORD-FRON" as "Stavanger" or "Nord-Fron". */
const placeName = (value: string) =>
	value
		.toLocaleLowerCase("nb")
		.replace(/(^|[\s-])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toLocaleUpperCase("nb"));

/** NAV's free-text dates ("Snarest", "15.01.2027"): only a clear day.month.year date is kept. */
function dueDate(value: unknown): string | null {
	const text = asString(value, 40);
	const iso = text && /^\d{4}-\d{2}-\d{2}/.exec(text)?.[0];
	if (iso) return iso;
	const match = text && /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text);
	return match ? `${match[3]}-${match[2]}-${match[1]}` : null;
}

export const nav: SourceAdapter = {
	id: "nav",
	registryId: "nav-norway",
	validBoard: (token) => navBoard(token) !== null,
	boardUrl: () => `${API}/api/v1/feed`,
	requestHeaders: (credentials) => (credentials.navToken ? { authorization: `Bearer ${credentials.navToken}` } : null),
	windowHeaders: (now) => ({
		"if-modified-since": new Date(now.getTime() - WINDOW_HOURS * 3_600_000).toUTCString(),
	}),
	countEntries(raw, board) {
		const items = asRecord(raw)?.items;
		if (!Array.isArray(items)) return null;
		let count = 0;
		for (const entry of latestEntries(raw).values())
			if (asString(entry.status, 20) === "ACTIVE" && matches(entry, board)) count++;
		return count;
	},
	closedIds(raw, board) {
		const filter = navBoard(board.token);
		return (
			[...latestEntries(raw)]
				.filter(([, entry]) => asString(entry.status, 20) !== "ACTIVE")
				// The place filter still applies (stopped ads keep their municipality); a masked title cannot be matched, so the
				// keyword is not checked: closing an ad this board never stored changes nothing.
				.filter(([, entry]) => !filter?.place || plain(asString(entry.municipal, 120) ?? "") === filter.place)
				.map(([uuid]) => uuid)
		);
	},
	normalize(raw, board) {
		const out: NormalizedListing[] = [];
		for (const [uuid, entry] of latestEntries(raw)) {
			if (asString(entry.status, 20) !== "ACTIVE" || !matches(entry, board)) continue;
			const title = asString(entry.title, 300);
			const company = asString(entry.businessName, 200);
			if (!title || !company) continue;
			const municipal = asString(entry.municipal, 120);
			const city = municipal ? placeName(municipal) : null;
			out.push({
				externalId: uuid,
				title,
				company,
				kind: looksLikeInternship(title) || /\b(praksis|lærling|traineeship)/i.test(title) ? "internship" : "job",
				country: "NO",
				city,
				locations: city ? [city] : [],
				arrangement: null,
				employmentType: null,
				team: null,
				// Filled from the ad; a listing that never gets its ad is never stored.
				description: "",
				skills: [],
				salary: null,
				postedAt: null,
				deadline: null,
				expiresAt: null,
				internship: null,
				listingUrl: `${AD_PAGE}${uuid}`,
				applyUrl: null,
				sponsorship: [],
				applicantCount: null,
			});
		}
		return out;
	},
	details: {
		maxPerRead: 20,
		provides: [
			"description",
			"listingUrl",
			"applyUrl",
			"sponsorship",
			"postedAt",
			"expiresAt",
			"employmentType",
			"deadline",
		],
		url: (listing) => (UUID.test(listing.externalId) ? `${API}/api/v1/feedentry/${listing.externalId}` : null),
		merge(listing, raw) {
			const entry = asRecord(raw);
			const ad = asRecord(entry?.ad_content);
			if (!entry || !ad || asString(entry.status, 20) !== "ACTIVE" || asString(ad.uuid, 60) !== listing.externalId)
				return null;
			const description = htmlToPlainText(asString(ad.description, 200_000) ?? "").slice(0, 60_000);
			if (!description) return null;
			const link = asHttpUrl(ad.link);
			const listingUrl = link?.startsWith(AD_PAGE) ? link : listing.listingUrl;
			const extent = asString(ad.extent, 40)?.toLowerCase() ?? "";
			const engagement = asString(ad.engagementtype, 40)?.toLowerCase() ?? "";
			return {
				...listing,
				description,
				listingUrl,
				// NAV's terms: "apply" goes to the source's own application route; the ad page has one when no link is given.
				applyUrl: asHttpUrl(ad.applicationUrl) ?? asHttpUrl(ad.sourceurl) ?? listingUrl,
				sponsorship: detectSponsorshipEvidence(description),
				postedAt: asIso(ad.published),
				expiresAt: asIso(ad.expires),
				employmentType: /lærling/.test(engagement)
					? "apprenticeship"
					: /vikariat|sesong|engasjement/.test(engagement)
						? "temporary"
						: /prosjekt|selvstendig/.test(engagement)
							? "contract"
							: extent === "heltid"
								? "full-time"
								: extent === "deltid"
									? "part-time"
									: null,
				deadline: dueDate(ad.applicationDue),
			};
		},
	},
};
