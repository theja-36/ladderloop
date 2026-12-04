import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { asArray, asHttpUrl, asNumber, asRecord, asString, looksLikeInternship } from "./types";

/**
 * Sweden's public employment service, Arbetsförmedlingen, through JobTech's JobSearch API
 * (jobsearch.api.jobtechdev.se/swagger.json, read 2026-12-04): `GET /search` with no key, `{ total: { value }, hits }`.
 * The swagger file states "Ads are licensed under CC0". Times have no zone and are Swedish local time.
 *
 * A "board" is `latest` (all ads, newest first) or a keyword search such as `data-analyst`. Ads that say they were
 * removed are skipped.
 */
const PAGE_SIZE = 100;
const BOARD = /^[a-z0-9][a-z0-9-]{0,50}$/;

/** A Swedish local time ("2026-12-04T18:30:20") as an ISO instant, using the Europe/Stockholm offset of that moment. */
export function stockholmToIso(value: unknown): string | null {
	const text = asString(value, 40);
	const match = text && /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(text);
	if (!match) return null;
	const [, y, mo, d, h, mi, s] = match.map(Number) as [number, number, number, number, number, number, number];
	const asUtc = Date.UTC(y, mo - 1, d, h, mi, s);
	if (!Number.isFinite(asUtc)) return null;
	// What Stockholm's clock read at that UTC instant tells the offset (+1 h in winter, +2 h in summer).
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat("en-GB", {
			timeZone: "Europe/Stockholm",
			hourCycle: "h23",
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			hour: "2-digit",
			minute: "2-digit",
			second: "2-digit",
		})
			.formatToParts(new Date(asUtc))
			.map((part) => [part.type, part.value]),
	);
	const shown = Date.UTC(
		Number(parts.year),
		Number(parts.month) - 1,
		Number(parts.day),
		Number(parts.hour),
		Number(parts.minute),
		Number(parts.second),
	);
	return new Date(asUtc - (shown - asUtc)).toISOString();
}

export const jobtech: SourceAdapter = {
	id: "jobtech",
	registryId: "jobtech-sweden",
	validBoard: (token) => BOARD.test(token),
	boardUrl: (board) => {
		const query = new URLSearchParams({ limit: String(PAGE_SIZE), sort: "pubdate-desc" });
		if (board.token !== "latest") query.set("q", board.token.replaceAll("-", " "));
		return `https://jobsearch.api.jobtechdev.se/search?${query}`;
	},
	isComplete(raw) {
		const total = asNumber(asRecord(asRecord(raw)?.total)?.value);
		return total !== null && total <= asArray(asRecord(raw)?.hits).length;
	},
	countEntries(raw) {
		const hits = asRecord(raw)?.hits;
		return Array.isArray(hits) ? hits.length : null;
	},
	normalize(raw) {
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(raw)?.hits)) {
			const ad = asRecord(entry);
			if (!ad || ad.removed === true) continue;
			const id = asString(ad.id, 60);
			const title = asString(ad.headline, 300);
			const company = asString(asRecord(ad.employer)?.name, 200);
			const listingUrl = asHttpUrl(ad.webpage_url);
			if (!id || !title || !company || !listingUrl || !listingUrl.startsWith("https://arbetsformedlingen.se/"))
				continue;
			const address = asRecord(ad.workplace_address);
			const city = asString(address?.city, 120) ?? asString(address?.municipality, 120);
			const region = asString(address?.region, 120);
			const country = asString(address?.country, 60);
			const hours = asString(asRecord(ad.working_hours_type)?.label, 40)?.toLowerCase() ?? "";
			const description = asString(asRecord(ad.description)?.text, 60_000) ?? "";
			const deadline = asString(ad.application_deadline, 40)?.slice(0, 10) ?? null;
			out.push({
				externalId: id,
				title,
				company,
				kind: looksLikeInternship(title) || /\bpraktik/i.test(title) ? "internship" : "job",
				// Only a workplace the ad places in Sweden is given a country.
				country: country === "Sverige" ? "SE" : null,
				city,
				locations: [[city, region].filter(Boolean).join(", ")].filter(Boolean),
				arrangement: null,
				employmentType: hours === "heltid" ? "full-time" : hours === "deltid" ? "part-time" : null,
				team: null,
				description,
				skills: [],
				// The pay fields are free text ("Fast månadslön"), with no amount to show.
				salary: null,
				postedAt: stockholmToIso(ad.publication_date),
				deadline: deadline && /^\d{4}-\d{2}-\d{2}$/.test(deadline) ? deadline : null,
				expiresAt: stockholmToIso(ad.last_publication_date),
				internship: null,
				listingUrl,
				applyUrl: asHttpUrl(asRecord(ad.application_details)?.url) ?? listingUrl,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
