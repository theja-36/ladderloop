import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { parseLocation } from "../location";
import { htmlToPlainText } from "../text";
import { child, childrenNamed, childText, isXmlElement, type XmlElement } from "../xml";
import { asIso, looksLikeInternship } from "./types";

/**
 * NHS Jobs Self-Serve API, XML search feed (nhsbsa.nhs.uk "NHS Jobs integration and benefits", read 2026-12-04; the
 * spec itself is a Word file and was not read). Shape checked against the live feed the same day:
 * `GET https://www.jobs.nhs.uk/api/v1/search_xml?keyword=&location=&sort=publicationDateDesc&page=`, no key, returns
 * `<nhsJobs><vacancyDetails>...</vacancyDetails>...<totalPages/><totalResults/></nhsJobs>`, 10 vacancies per page (no
 * page size parameter was found). With no keyword it lists every open vacancy in England and Wales.
 *
 * The feed's `<url>` points at beta.jobs.nhs.uk; the same advert path is served on www.jobs.nhs.uk, which is used.
 * `<salary>` carries no period ("£28392.00 to £31157.00", "£13.21", "Negotiable"), so pay is kept only when the text
 * states one. `<postDate>` has no time zone and is read as UTC. `<description>` is a short, truncated snippet.
 *
 * A "board" is one search: `latest` (everything, newest first), `nurse`, or `data-analyst.leeds` (keywords and a
 * place). NHSBSA describes the feed as a way for employers to show NHS Jobs listings on their own sites; terms for
 * showing them in another product were not found.
 */
const BOARD = /^([a-z0-9][a-z0-9-]{0,50})(?:\.([a-z0-9][a-z0-9-]{0,40}))?$/;
const ADVERT = /^https:\/\/(?:beta|www)\.jobs\.nhs\.uk\/candidate\/jobadvert\/([A-Za-z0-9-]{1,60})$/;

export function nhsJobsBoard(token: string) {
	const match = BOARD.exec(token);
	if (!match) return null;
	const keyword = match[1] === "latest" ? null : (match[1] ?? "").replaceAll("-", " ");
	return { keyword, location: match[2]?.replaceAll("-", " ") ?? null };
}

const TYPES: Record<string, NormalizedListing["employmentType"]> = {
	"fixed term": "temporary",
	"fixed-term": "temporary",
	bank: "temporary",
	locum: "temporary",
	secondment: "temporary",
	apprenticeship: "apprenticeship",
};

const PERIODS: Record<string, "year" | "month" | "hour"> = {
	year: "year",
	annum: "year",
	month: "month",
	hour: "hour",
};
const AMOUNT = String.raw`£\s?(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)`;
const SALARY = new RegExp(
	String.raw`^${AMOUNT}(?:\s*(?:to|-|–)\s*${AMOUNT})?\s+(?:a|an|per)\s+(year|annum|month|hour)$`,
	"i",
);

/** Pay only when the whole text is an amount or range with a stated period, e.g. "£31,049 to £37,796 a year". */
export function nhsSalary(text: string | null): NormalizedListing["salary"] {
	const match = text ? SALARY.exec(text.trim()) : null;
	if (!match) return null;
	const amount = (value: string | undefined) => {
		const number = value ? Number(value.replaceAll(",", "")) : Number.NaN;
		return Number.isFinite(number) && number > 0 ? number : null;
	};
	const min = amount(match[1]);
	const max = amount(match[2]) ?? min;
	const period = PERIODS[match[3]?.toLowerCase() ?? ""];
	if (min === null || !period || (max !== null && max < min)) return null;
	return { min, max, currency: "GBP", period };
}

/** "2026-12-02T14:35:07.340801631" (no zone, up to nanoseconds) to ISO, read as UTC. */
function postDate(value: string | null): string | null {
	const match = value ? /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d+)?$/.exec(value) : null;
	return match ? asIso(`${match[1]}Z`) : null;
}

function placesOf(vacancy: XmlElement) {
	return childrenNamed(child(vacancy, "locations"), "location")
		.map((location) => location.text.trim().slice(0, 200))
		.filter(Boolean);
}

const isFeed = (raw: unknown): raw is XmlElement => isXmlElement(raw) && raw.name === "nhsJobs";

export const nhsJobs: SourceAdapter = {
	id: "nhs-jobs",
	registryId: "nhs-jobs",
	format: "xml",
	validBoard: (token) => nhsJobsBoard(token) !== null,
	boardUrl: (board) => {
		const parsed = nhsJobsBoard(board.token);
		const params = new URLSearchParams();
		if (parsed?.keyword) params.set("keyword", parsed.keyword);
		if (parsed?.location) params.set("location", parsed.location);
		params.set("sort", "publicationDateDesc");
		return `https://www.jobs.nhs.uk/api/v1/search_xml?${params}`;
	},
	countEntries: (raw) => (isFeed(raw) ? childrenNamed(raw, "vacancyDetails").length : null),
	isComplete(raw) {
		if (!isFeed(raw)) return false;
		const text = childText(raw, "totalResults", 20);
		const total = text === null ? Number.NaN : Number(text);
		return Number.isInteger(total) && total <= childrenNamed(raw, "vacancyDetails").length;
	},
	normalize(raw) {
		const out: NormalizedListing[] = [];
		if (!isFeed(raw)) return out;
		for (const vacancy of childrenNamed(raw, "vacancyDetails")) {
			const id = childText(vacancy, "id", 60);
			const title = childText(vacancy, "title", 300);
			const company = childText(vacancy, "employer", 200);
			const advert = ADVERT.exec(childText(vacancy, "url") ?? "");
			if (!id || !/^\d+$/.test(id) || !title || !company || !advert) continue;
			const listingUrl = `https://www.jobs.nhs.uk/candidate/jobadvert/${advert[1]}`;
			const places = placesOf(vacancy);
			const first = parseLocation(places[0] ?? null);
			const city = first.city && !/^(nationally|various|multiple)\b/i.test(first.city) ? first.city : null;
			const description = htmlToPlainText(childText(vacancy, "description", 20_000) ?? "");
			const close = childText(vacancy, "closeDate", 20);
			out.push({
				externalId: id,
				title,
				company,
				kind: looksLikeInternship(title) ? "internship" : "job",
				country: "GB",
				city,
				locations: [...new Set(places)].slice(0, 20),
				arrangement: places.map((place) => parseLocation(place).arrangement).find(Boolean) ?? null,
				employmentType: TYPES[childText(vacancy, "type", 40)?.toLowerCase() ?? ""] ?? null,
				team: null,
				description: description.slice(0, 60_000),
				skills: [],
				salary: nhsSalary(childText(vacancy, "salary", 200)),
				postedAt: postDate(childText(vacancy, "postDate", 64)),
				deadline: close && /^\d{4}-\d{2}-\d{2}$/.test(close) && asIso(close) ? close : null,
				// A page holds only 10 vacancies, so reads are rarely complete and absence closes nothing: each advert closes
				// itself at the end of its closing date instead (UK time, read as UTC).
				expiresAt: close && /^\d{4}-\d{2}-\d{2}$/.test(close) ? asIso(`${close}T23:59:59Z`) : null,
				internship: null,
				listingUrl,
				applyUrl: listingUrl,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
