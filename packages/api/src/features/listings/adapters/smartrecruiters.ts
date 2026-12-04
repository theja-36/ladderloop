import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { htmlToPlainText } from "../text";
import { asArray, asHttpUrl, asIso, asNumber, asRecord, asString, looksLikeInternship } from "./types";

/**
 * SmartRecruiters Posting API (developers.smartrecruiters.com/reference/v1listpostings, read 2026-12-04; shape checked
 * against a public company's postings the same day): `GET
 * https://api.smartrecruiters.com/v1/companies/{company}/postings?limit=100`, no key for public postings, `{ totalFound,
 * content: [...] }`. The list has no job text, so each NEW posting gets one detail call (`/postings/{id}`, its `jobAd`
 * sections and links), at most `maxPerRead` per read; stored postings keep their text (`../details`).
 *
 * A "board" is the company identifier as it appears in jobs.smartrecruiters.com/{company}.
 */
const BOARD = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const API = "https://api.smartrecruiters.com/v1/companies";
const SITE = "https://jobs.smartrecruiters.com/";

const TYPES: Record<string, NormalizedListing["employmentType"]> = {
	permanent: "full-time",
	full_time: "full-time",
	part_time: "part-time",
	contract: "contract",
	temporary: "temporary",
	apprenticeship: "apprenticeship",
};

const label = (value: unknown, max = 200) => asString(asRecord(value)?.label, max);

export const smartrecruiters: SourceAdapter = {
	id: "smartrecruiters",
	registryId: "smartrecruiters",
	validBoard: (token) => BOARD.test(token),
	boardUrl: (board) => `${API}/${encodeURIComponent(board.token)}/postings?limit=100&offset=0`,
	isComplete(raw) {
		const total = asNumber(asRecord(raw)?.totalFound);
		return total !== null && total <= asArray(asRecord(raw)?.content).length;
	},
	countEntries(raw) {
		const content = asRecord(raw)?.content;
		return Array.isArray(content) ? content.length : null;
	},
	normalize(raw, board) {
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(raw)?.content)) {
			const posting = asRecord(entry);
			if (!posting) continue;
			const id = asString(posting.id, 60);
			const title = asString(posting.name, 300);
			const company = asString(asRecord(posting.company)?.name, 200);
			if (!id || !/^\d+$/.test(id) || !title || !company) continue;
			const place = asRecord(posting.location);
			const code = asString(place?.country, 2)?.toUpperCase() ?? null;
			const typeId = asString(asRecord(posting.typeOfEmployment)?.id, 40)?.toLowerCase() ?? "";
			const typeLabel = label(posting.typeOfEmployment, 40)?.toLowerCase() ?? "";
			const experience = asString(asRecord(posting.experienceLevel)?.id, 40)?.toLowerCase() ?? "";
			const full = asString(place?.fullLocation, 200);
			out.push({
				externalId: id,
				title,
				company,
				kind:
					typeId === "internship" || experience === "internship" || looksLikeInternship(title) ? "internship" : "job",
				country: code && /^[A-Z]{2}$/.test(code) ? (code === "UK" ? "GB" : code) : null,
				city: asString(place?.city, 120),
				locations: full ? [full] : [],
				arrangement: place?.remote === true ? "remote" : place?.hybrid === true ? "hybrid" : null,
				employmentType:
					TYPES[typeId] ?? (/full/.test(typeLabel) ? "full-time" : /part/.test(typeLabel) ? "part-time" : null),
				team: label(posting.department) ?? label(posting.function),
				// Filled from the detail call; a listing that never gets one is never stored.
				description: "",
				skills: [],
				salary: null,
				postedAt: asIso(posting.releasedDate),
				deadline: null,
				internship: null,
				// SmartRecruiters' public page for the posting; replaced by the exact `postingUrl` from the detail.
				listingUrl: `${SITE}${encodeURIComponent(board.token)}/${id}`,
				applyUrl: null,
				sponsorship: [],
				applicantCount: null,
			});
		}
		return out;
	},
	details: {
		maxPerRead: 20,
		provides: ["description", "listingUrl", "applyUrl", "sponsorship"],
		url: (listing, board) =>
			/^\d+$/.test(listing.externalId)
				? `${API}/${encodeURIComponent(board.token)}/postings/${listing.externalId}`
				: null,
		merge(listing, raw) {
			const detail = asRecord(raw);
			if (!detail || asString(detail.id, 60) !== listing.externalId || detail.active === false) return null;
			const sections = asRecord(asRecord(detail.jobAd)?.sections);
			const html = ["companyDescription", "jobDescription", "qualifications", "additionalInformation"]
				.map((name) => {
					const section = asRecord(sections?.[name]);
					const text = asString(section?.text, 100_000);
					return text ? `<h2>${asString(section?.title, 200) ?? ""}</h2>${text}` : "";
				})
				.join("");
			const description = htmlToPlainText(html).slice(0, 60_000);
			if (!description) return null;
			const onSite = (value: unknown) => {
				const url = asHttpUrl(value);
				return url?.startsWith(SITE) ? url : null;
			};
			return {
				...listing,
				description,
				listingUrl: onSite(detail.postingUrl) ?? listing.listingUrl,
				applyUrl: onSite(detail.applyUrl),
				sponsorship: detectSponsorshipEvidence(description),
			};
		},
	},
};
