import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { asArray, asHttpUrl, asIso, asNumber, asRecord, asString } from "./types";

/**
 * England's "Find an apprenticeship" service, through the Department for Education's Display Advert API v2
 * (developer.apprenticeships.education.gov.uk/Documentation/display-advert-api-v2, read 2026-12-04):
 * `GET https://api.apprenticeships.education.gov.uk/vacancies/vacancy` with the operator's subscription key in
 * `Ocp-Apim-Subscription-Key` and `X-Version: 2`. 150 requests per 5 minutes. Content is under the Open Government
 * Licence v3.0 unless stated otherwise.
 *
 * UNVERIFIED CONTAINER. The documentation names the vacancy fields (`vacancyReference`, `title`, `employerName`,
 * `addresses`, `description`, `vacancyUrl`, `applicationUrl`, `postedDate`, `closingDate`, `wage`) and the page fields
 * (`total`, `totalFiltered`, `totalPages`) but the list's own name was not read; this reads `vacancies`. A response
 * that does not match yields nothing and is quarantined, never stored.
 *
 * The only board is `latest`: the newest 100 vacancies in England.
 */
const UNITS: Record<string, "year" | "month" | "hour"> = { annually: "year", monthly: "month", hourly: "hour" };

function wageOf(value: unknown): NormalizedListing["salary"] {
	const wage = asRecord(value);
	const amount = asNumber(wage?.wageAmount);
	const unit = UNITS[asString(wage?.wageUnit, 20)?.toLowerCase() ?? ""];
	// Only a stated amount with a stated unit; "National Minimum Wage for apprentices" and the like stay as text.
	if (amount === null || amount <= 0 || !unit) return null;
	return { min: amount, max: amount, currency: "GBP", period: unit };
}

const PLACE_LINES = ["addressLine2", "addressLine3", "addressLine4", "postcode"] as const;

export const apprenticeships: SourceAdapter = {
	id: "apprenticeships",
	registryId: "find-an-apprenticeship",
	validBoard: (token) => token === "latest",
	boardUrl: () =>
		"https://api.apprenticeships.education.gov.uk/vacancies/vacancy?Sort=AgeDesc&PageNumber=1&PageSize=100",
	requestHeaders: (credentials) =>
		credentials.apprenticeshipsApiKey
			? { "Ocp-Apim-Subscription-Key": credentials.apprenticeshipsApiKey, "X-Version": "2" }
			: null,
	isComplete: (raw) => (asNumber(asRecord(raw)?.totalPages) ?? 2) <= 1,
	countEntries(raw) {
		const vacancies = asRecord(raw)?.vacancies;
		return Array.isArray(vacancies) ? vacancies.length : null;
	},
	normalize(raw) {
		const out: NormalizedListing[] = [];
		for (const entry of asArray(asRecord(raw)?.vacancies)) {
			const vacancy = asRecord(entry);
			if (!vacancy) continue;
			const id = asString(vacancy.vacancyReference, 60) ?? asNumber(vacancy.vacancyReference)?.toString() ?? null;
			const title = asString(vacancy.title, 300);
			const company = asString(vacancy.employerName, 200);
			const url = asHttpUrl(vacancy.vacancyUrl);
			if (
				!id ||
				!title ||
				!company ||
				!url ||
				!/^https:\/\/([a-z0-9-]+\.)*(gov\.uk|apprenticeships\.education\.gov\.uk)\//.test(url)
			)
				continue;
			const addresses = asArray(vacancy.addresses)
				.map(asRecord)
				.filter((value): value is Record<string, unknown> => value !== null);
			// The first address line is a street; the town lines and postcode are enough to place the job.
			const locations = addresses
				.map((address) =>
					PLACE_LINES.map((line) => asString(address[line], 120))
						.filter(Boolean)
						.join(", "),
				)
				.filter(Boolean)
				.slice(0, 20);
			const description = [asString(vacancy.description, 20_000), asString(vacancy.fullDescription, 40_000)]
				.filter(Boolean)
				.join("\n\n");
			const closing = asString(vacancy.closingDate, 40)?.slice(0, 10) ?? null;
			out.push({
				externalId: id,
				title,
				company,
				kind: "job",
				country: "GB",
				city: null,
				locations: vacancy.isNationalVacancy === true ? ["Across England", ...locations].slice(0, 20) : locations,
				arrangement: null,
				employmentType: "apprenticeship",
				team: null,
				description: description.slice(0, 60_000),
				skills: [],
				salary: wageOf(vacancy.wage),
				postedAt: asIso(vacancy.postedDate),
				deadline: closing && /^\d{4}-\d{2}-\d{2}$/.test(closing) ? closing : null,
				internship: null,
				listingUrl: url,
				applyUrl: asHttpUrl(vacancy.applicationUrl) ?? url,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
