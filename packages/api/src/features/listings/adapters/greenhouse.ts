import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { parseLocation } from "../location";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asRecord, asString, looksLikeInternship } from "./types";

/**
 * Greenhouse Job Board API (docs.greenhouse.io/job-board.html): `GET boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true`.
 * Maps only documented fields. `pay_input_ranges` does not state a period in the documentation read, so pay is not
 * mapped rather than guessed. Registry approval is still `unreviewed`: this adapter is parsing code, not permission.
 */
export const greenhouse: SourceAdapter = {
	id: "greenhouse",
	registryId: "greenhouse",
	boardUrl: (board) =>
		`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.token)}/jobs?content=true`,
	countEntries: (raw) => {
		const jobs = asRecord(raw)?.jobs;
		return Array.isArray(jobs) ? jobs.length : null;
	},
	normalize(raw, board) {
		const root = asRecord(raw);
		const out: NormalizedListing[] = [];
		for (const entry of asArray(root?.jobs)) {
			const job = asRecord(entry);
			if (!job) continue;
			const id = job.id;
			const title = asString(job.title, 300);
			const url = asHttpUrl(job.absolute_url);
			if ((typeof id !== "number" && typeof id !== "string") || !title || !url) continue;
			const locationName = asString(asRecord(job.location)?.name, 200);
			const place = parseLocation(locationName);
			const description = htmlToPlainText(asString(job.content, 200_000) ?? "");
			const department = asString(asRecord(asArray(job.departments)[0])?.name, 200);
			out.push({
				externalId: String(id),
				title,
				company: asString(job.company_name, 200) ?? board.token,
				kind: looksLikeInternship(title) ? "internship" : "job",
				country: place.country,
				city: place.city,
				locations: locationName ? [locationName] : [],
				arrangement: place.arrangement,
				employmentType: null,
				team: department,
				description,
				skills: [],
				salary: null,
				postedAt: asIso(job.first_published) ?? asIso(job.updated_at),
				deadline: null,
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
