import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { countryFromText } from "../location";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asRecord, asString, looksLikeInternship } from "./types";

/**
 * Workable public jobs endpoint (workable.readme.io/reference/jobs-1 and help.workable.com article 115012771647, read
 * 2026-12-04): `GET https://www.workable.com/api/accounts/{subdomain}?details=true` with no key, `{ name, jobs: [...] }`.
 * Field names come from the reference; the adapter is not checked against a live account. A "board" is the
 * employer's Workable subdomain. Workable states no pay in this feed.
 */
const BOARD = /^[a-z0-9][a-z0-9-]{0,62}$/;

const TYPES: Record<string, NormalizedListing["employmentType"]> = {
	"full-time": "full-time",
	"part-time": "part-time",
	contract: "contract",
	temporary: "temporary",
};

const ARRANGEMENTS: Record<string, NormalizedListing["arrangement"]> = {
	on_site: "onsite",
	hybrid: "hybrid",
	remote: "remote",
};

const isWorkableUrl = (url: string) => {
	const host = new URL(url).hostname;
	return url.startsWith("https://") && (host === "workable.com" || host.endsWith(".workable.com"));
};

export const workable: SourceAdapter = {
	id: "workable",
	registryId: "workable",
	validBoard: (token) => BOARD.test(token),
	boardUrl: (board) => `https://www.workable.com/api/accounts/${board.token}?details=true`,
	countEntries(raw) {
		const jobs = asRecord(raw)?.jobs;
		return Array.isArray(jobs) ? jobs.length : null;
	},
	normalize(raw) {
		const out: NormalizedListing[] = [];
		const account = asRecord(raw);
		const company = asString(account?.name, 200);
		if (!company) return out;
		for (const entry of asArray(account?.jobs)) {
			const job = asRecord(entry);
			if (!job) continue;
			const id = asString(job.shortcode, 60) ?? asString(job.code, 60);
			const title = asString(job.title, 300);
			const url = asHttpUrl(job.url) ?? asHttpUrl(job.shortlink);
			if (!id || !title || !url || !isWorkableUrl(url)) continue;
			const city = asString(job.city, 120);
			const countryName = asString(job.country, 80);
			const type = asString(job.employment_type, 40)?.toLowerCase() ?? "";
			const description = htmlToPlainText(asString(job.description, 200_000) ?? "");
			const apply = asHttpUrl(job.application_url);
			const published = asString(job.published_on, 40);
			out.push({
				externalId: id,
				title,
				company,
				kind: /intern/.test(type) || looksLikeInternship(title) ? "internship" : "job",
				country: countryName ? countryFromText(countryName) : null,
				city,
				locations: [[city, asString(job.state, 80), countryName].filter(Boolean).join(", ")].filter(Boolean),
				arrangement:
					ARRANGEMENTS[asString(job.workplace_type, 20)?.toLowerCase() ?? ""] ??
					(job.telecommuting === true ? "remote" : null),
				employmentType: TYPES[type] ?? null,
				team: asString(job.department, 200),
				description: description.slice(0, 60_000),
				skills: [],
				salary: null,
				postedAt:
					asIso(published && /^\d{4}-\d{2}-\d{2}$/.test(published) ? `${published}T00:00:00Z` : published) ??
					asIso(job.created_at),
				deadline: null,
				internship: null,
				listingUrl: url,
				applyUrl: apply && isWorkableUrl(apply) ? apply : url,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
