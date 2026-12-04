import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { countryFromText } from "../location";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asNumber, asRecord, asString, looksLikeInternship } from "./types";

const PERIODS: Record<string, "hour" | "month" | "year"> = { hourly: "hour", monthly: "month", annual: "year" };
const EMPLOYMENT: Record<string, "full-time" | "part-time" | "contract" | "temporary" | "other"> = {
	"Full Time": "full-time",
	"Part Time": "part-time",
	Contractor: "contract",
	Temporary: "temporary",
	Volunteer: "other",
	Other: "other",
};

/** Unix seconds, as the Himalayas specification gives its dates. */
const fromSeconds = (value: unknown) => {
	const seconds = asNumber(value);
	if (seconds === null || seconds <= 0 || seconds > 4_102_444_800) return null;
	return new Date(seconds * 1000).toISOString();
};

/**
 * Himalayas remote jobs (himalayas.app/docs/openapi.json, read 2026-11-27): `GET himalayas.app/jobs/api`, one feed of
 * remote roles, at most 20 a page. Its terms ask for the apply link unchanged, a visible link to the source, no passing
 * of jobs to other boards, and removal on expiry. Entries past their expiry are not read, and stored ones are closed
 * when their expiry passes (`expiry.ts`, run by the scheduler).
 */
export const himalayas: SourceAdapter = {
	id: "himalayas",
	registryId: "himalayas",
	boardUrl: () => "https://himalayas.app/jobs/api?limit=20",
	validBoard: (token) => token === "browse",
	countEntries: (raw) => {
		const jobs = asRecord(raw)?.jobs;
		return Array.isArray(jobs) ? jobs.length : null;
	},
	// One page of a longer feed: nothing absent from it may be closed.
	isComplete: (raw) => !asRecord(raw)?.nextCursor,
	normalize(raw) {
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(raw)?.jobs)) {
			const job = asRecord(entry);
			if (!job) continue;
			const id = asString(job.guid, 200);
			const title = asString(job.title, 300);
			const company = asString(job.companyName, 200);
			const link = asString(job.applicationLink);
			// Checked as a web address, then kept exactly as given: the source asks for it unchanged.
			const url = link && asHttpUrl(link) ? link : null;
			if (!id || !title || !company || !url) continue;
			const expires = fromSeconds(job.expiryDate);
			if (expires && Date.parse(expires) < Date.now()) continue;
			const locations = asArray(job.locationRestrictions)
				.flatMap((value) => asString(value, 100) ?? [])
				.slice(0, 20);
			const description = htmlToPlainText(asString(job.description, 200_000) ?? "");
			const type = asString(job.employmentType, 40) ?? "";
			const period = PERIODS[asString(job.salaryPeriod, 20) ?? ""];
			const currency = asString(job.currency, 3)?.toUpperCase();
			const min = asNumber(job.minSalary);
			const max = asNumber(job.maxSalary);
			out.push({
				externalId: id,
				title,
				company,
				kind: type === "Intern" || looksLikeInternship(title) ? "internship" : "job",
				// Several countries, or none (worldwide), is not one country.
				country: locations.length === 1 ? countryFromText(locations[0] ?? "") : null,
				city: null,
				locations: locations.length > 0 ? locations : ["Worldwide"],
				arrangement: "remote",
				employmentType: EMPLOYMENT[type] ?? null,
				team: null,
				description,
				skills: [],
				salary:
					period && currency && /^[A-Z]{3}$/.test(currency) && (min !== null || max !== null)
						? { min, max, currency, period }
						: null,
				postedAt: fromSeconds(job.pubDate),
				deadline: null,
				expiresAt: expires,
				internship: null,
				listingUrl: url,
				applyUrl: url,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
