import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { countryFromText, parseLocation } from "../location";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asNumber, asRecord, asString, looksLikeInternship } from "./types";

const PERIODS: Record<string, "hour" | "month" | "year"> = {
	"per-year-salary": "year",
	"per-month-salary": "month",
	"per-hour-wage": "hour",
};

/**
 * Lever Postings API (github.com/lever/postings-api): `GET api.lever.co/v0/postings/{site}?mode=json`. Pay is mapped
 * only when `salaryRange.interval` is one of the three periods the product supports; otherwise it stays unknown.
 */
export const lever: SourceAdapter = {
	id: "lever",
	registryId: "lever",
	boardUrl: (board) => `https://api.lever.co/v0/postings/${encodeURIComponent(board.token)}?mode=json`,
	countEntries: (raw) => (Array.isArray(raw) ? raw.length : null),
	normalize(raw, board) {
		const out: NormalizedListing[] = [];
		for (const entry of asArray(raw)) {
			const posting = asRecord(entry);
			if (!posting) continue;
			const id = asString(posting.id, 200);
			const title = asString(posting.text, 300);
			const url = asHttpUrl(posting.hostedUrl);
			if (!id || !title || !url) continue;
			const categories = asRecord(posting.categories);
			const locationName = asString(categories?.location, 200);
			const place = parseLocation(locationName);
			const commitment = asString(categories?.commitment, 100);
			const workplace = asString(posting.workplaceType, 20);
			const arrangement =
				workplace === "remote" || workplace === "hybrid"
					? workplace
					: workplace === "on-site"
						? "onsite"
						: place.arrangement;
			const description = htmlToPlainText(
				asString(posting.description, 200_000) ?? asString(posting.descriptionPlain, 200_000) ?? "",
			);
			const range = asRecord(posting.salaryRange);
			const period = PERIODS[asString(range?.interval, 40) ?? ""];
			const currency = asString(range?.currency, 3)?.toUpperCase();
			const min = asNumber(range?.min);
			const max = asNumber(range?.max);
			const internship = looksLikeInternship(title, commitment);
			const employmentType = /full/i.test(commitment ?? "")
				? "full-time"
				: /part/i.test(commitment ?? "")
					? "part-time"
					: /contract/i.test(commitment ?? "")
						? "contract"
						: null;
			out.push({
				externalId: id,
				title,
				company: board.token,
				kind: internship ? "internship" : "job",
				country: countryFromText(asString(posting.country, 3) ?? "") ?? place.country,
				city: place.city,
				locations: locationName ? [locationName] : [],
				arrangement,
				employmentType,
				team: asString(categories?.team, 200),
				description,
				skills: [],
				salary:
					period && currency && /^[A-Z]{3}$/.test(currency) && (min !== null || max !== null)
						? { min, max, currency, period }
						: null,
				postedAt: asIso(
					typeof posting.createdAt === "number" ? new Date(posting.createdAt).toISOString() : posting.createdAt,
				),
				deadline: null,
				internship: null,
				listingUrl: url,
				applyUrl: asHttpUrl(posting.applyUrl) ?? url,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
