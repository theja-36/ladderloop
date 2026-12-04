import type { SourceAdapter } from "./types";
import type { NormalizedListing } from "@reactive-resume/schema/listings";
import { detectSponsorshipEvidence } from "../evidence";
import { htmlToPlainText } from "../text";
import { child, childrenNamed, childText, isXmlElement, type XmlElement } from "../xml";
import { asHttpUrl, asIso, looksLikeInternship } from "./types";

/**
 * Personio public job feed (developer.personio.de/docs/retrieving-open-job-positions, read 2026-12-04; shape checked
 * against Personio's own feed the same day): `GET https://{account}.jobs.personio.de/xml?language=en`, no key, XML
 * `<workzag-jobs><position>...`. Personio is common with German and European employers.
 *
 * The feed gives the office as a city name only, so no country is guessed. When a position has no `subcompany`, the
 * employer name is the one the operator gave the board (its label); with neither, the position is skipped.
 */
const BOARD = /^[a-z0-9][a-z0-9-]{0,62}$/;

const SCHEDULES: Record<string, NormalizedListing["employmentType"]> = {
	"full-time": "full-time",
	"part-time": "part-time",
	"full-or-part-time": null,
};

const TYPES: Record<string, NormalizedListing["employmentType"]> = {
	freelance: "contract",
	temporary: "temporary",
	trainee: "apprenticeship",
};

const PERIODS: Record<string, "year" | "month" | "hour"> = { yearly: "year", monthly: "month", hourly: "hour" };

function salaryOf(position: XmlElement): NormalizedListing["salary"] {
	const info = child(position, "salaryInformation");
	if (!info) return null;
	const currency = childText(info, "currencyCode", 3)?.toUpperCase();
	const period = PERIODS[childText(info, "type", 20)?.toLowerCase() ?? ""];
	const amount = (name: string) => {
		const value = Number(childText(info, name, 30));
		return Number.isFinite(value) && value > 0 ? value : null;
	};
	const min = amount("min");
	const max = amount("max");
	if (!currency || !/^[A-Z]{3}$/.test(currency) || !period || (min === null && max === null)) return null;
	return { min, max, currency, period };
}

export const personio: SourceAdapter = {
	id: "personio",
	registryId: "personio",
	format: "xml",
	validBoard: (token) => BOARD.test(token),
	boardUrl: (board) => `https://${board.token}.jobs.personio.de/xml?language=en`,
	countEntries: (raw) =>
		isXmlElement(raw) && raw.name === "workzag-jobs" ? childrenNamed(raw, "position").length : null,
	normalize(raw, board) {
		const out: NormalizedListing[] = [];
		if (!isXmlElement(raw) || raw.name !== "workzag-jobs") return out;
		const host = `https://${board.token}.jobs.personio.de/`;
		for (const position of childrenNamed(raw, "position")) {
			const id = childText(position, "id", 60);
			const title = childText(position, "name", 300);
			const company = childText(position, "subcompany", 200) ?? board.label?.trim().slice(0, 200) ?? null;
			const applyUrl = asHttpUrl(childText(position, "applyUrl"));
			if (!id || !title || !company || !applyUrl?.startsWith(host)) continue;
			const offices = [
				childText(position, "office", 120),
				...childrenNamed(child(position, "additionalOffices"), "office").map((office) => office.text.trim()),
			].filter((office): office is string => Boolean(office));
			const html =
				child(position, "jobDescriptionCombined")?.text ??
				childrenNamed(child(position, "jobDescriptions"), "jobDescription")
					.map((part) => `<h2>${childText(part, "name", 300) ?? ""}</h2>${child(part, "value")?.text ?? ""}`)
					.join("");
			const description = htmlToPlainText(html.slice(0, 200_000));
			const type = childText(position, "employmentType", 40)?.toLowerCase() ?? "";
			const schedule = childText(position, "schedule", 40)?.toLowerCase() ?? "";
			const remote = offices.some((office) => /\bremote\b/i.test(office));
			out.push({
				externalId: id,
				title,
				company,
				kind: type === "intern" || looksLikeInternship(title) ? "internship" : "job",
				country: null,
				city: offices[0] && !/\bremote\b/i.test(offices[0]) ? offices[0] : null,
				locations: [...new Set(offices)].slice(0, 20),
				arrangement: remote ? "remote" : null,
				employmentType: TYPES[type] ?? SCHEDULES[schedule] ?? null,
				team: childText(position, "department", 200),
				description: description.slice(0, 60_000),
				skills: (childText(position, "keywords", 2000) ?? "")
					.split(",")
					.map((keyword) => keyword.trim().slice(0, 80))
					.filter(Boolean)
					.slice(0, 50),
				salary: salaryOf(position),
				postedAt: asIso(childText(position, "createdAt", 64)),
				deadline: null,
				internship: null,
				listingUrl: applyUrl,
				applyUrl,
				sponsorship: detectSponsorshipEvidence(description),
				applicantCount: null,
			});
		}
		return out;
	},
};
