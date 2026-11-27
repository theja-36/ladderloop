import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { countryFromText, parseLocation } from "../location";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asNumber, asRecord, asString, looksLikeInternship } from "./types";

const TYPES: Record<string, NormalizedListing["employmentType"]> = {
	FullTime: "full-time",
	PartTime: "part-time",
	Contract: "contract",
	Temporary: "temporary",
};

function salaryOf(compensation: Record<string, unknown> | null): NormalizedListing["salary"] {
	for (const tier of asArray(compensation?.compensationTiers)) {
		for (const component of asArray(asRecord(tier)?.components)) {
			const part = asRecord(component);
			if (!part || asString(part.compensationType, 40)?.toLowerCase() !== "salary") continue;
			const interval = asString(part.interval, 40)?.toLowerCase() ?? "";
			const period = /year/.test(interval)
				? "year"
				: /month/.test(interval)
					? "month"
					: /hour/.test(interval)
						? "hour"
						: null;
			const currency = asString(part.currencyCode, 3)?.toUpperCase();
			const min = asNumber(part.minValue);
			const max = asNumber(part.maxValue);
			if (period && currency && /^[A-Z]{3}$/.test(currency) && (min !== null || max !== null))
				return { min, max, currency, period };
		}
	}
	return null;
}

/**
 * Ashby public job posting API (developers.ashbyhq.com/docs/public-job-posting-api):
 * `GET api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true`. Read-only; unlisted jobs are skipped.
 */
export const ashby: SourceAdapter = {
	id: "ashby",
	registryId: "ashby",
	boardUrl: (board) =>
		`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board.token)}?includeCompensation=true`,
	countEntries: (raw) => {
		const jobs = asRecord(raw)?.jobs;
		return Array.isArray(jobs) ? jobs.length : null;
	},
	normalize(raw, board) {
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(raw)?.jobs)) {
			const job = asRecord(entry);
			if (!job || job.isListed === false) continue;
			const title = asString(job.title, 300);
			const url = asHttpUrl(job.jobUrl);
			const id = asString(job.id, 200) ?? url;
			if (!title || !url || !id) continue;
			const place = parseLocation(asString(job.location, 200));
			const address = asRecord(asRecord(job.address)?.postalAddress);
			const workplace = asString(job.workplaceType, 20)?.toLowerCase();
			const arrangement =
				workplace === "remote" || workplace === "hybrid"
					? workplace
					: workplace === "onsite"
						? "onsite"
						: job.isRemote === true
							? "remote"
							: place.arrangement;
			const employmentType = TYPES[asString(job.employmentType, 40) ?? ""] ?? null;
			const description = htmlToPlainText(
				asString(job.descriptionHtml, 200_000) ?? asString(job.descriptionPlain, 200_000) ?? "",
			);
			const internship = asString(job.employmentType, 40) === "Intern" || looksLikeInternship(title);
			out.push({
				externalId: id,
				title,
				company: board.token,
				kind: internship ? "internship" : "job",
				country: countryFromText(asString(address?.addressCountry, 80) ?? "") ?? place.country,
				city: asString(address?.addressLocality, 120) ?? place.city,
				locations: [
					asString(job.location, 200),
					...asArray(job.secondaryLocations).map((entry) => asString(asRecord(entry)?.location, 200)),
				].filter((value): value is string => Boolean(value)),
				arrangement,
				employmentType,
				team: asString(job.team, 200) ?? asString(job.department, 200),
				description,
				skills: [],
				salary: salaryOf(asRecord(job.compensation)),
				postedAt: asIso(job.publishedAt),
				deadline: null,
				internship: null,
				listingUrl: url,
				applyUrl: asHttpUrl(job.applyUrl) ?? url,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
