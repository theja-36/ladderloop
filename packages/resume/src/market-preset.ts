import type { MarketProposal } from "./market-proposal";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { CareerStage, MarketResumeProfile, MarketSectionKey } from "@reactive-resume/schema/resume/market-profile";
import { marketResumeProfileFor } from "@reactive-resume/schema/resume/market-profile";
import {
	desiredOrder,
	effectiveTitle,
	hidePhotoProposal,
	inferCareerStage,
	isEnglish,
	isKnownEnglishTitle,
	placeName,
	reorderSectionsProposal,
	setDateFormatProposal,
	setPageFormatProposal,
	setSectionHiddenProposal,
	setSectionTitleProposal,
	titleAccepted,
	visibleItems,
} from "./market-utils";
import { blockText } from "./proposals";

/** EU and EEA countries (and Switzerland) where the Europass CV is recognised. The UK is not one of them. */
export const EUROPASS_COUNTRIES: ReadonlySet<string> = new Set([
	"AT",
	"BE",
	"BG",
	"CH",
	"CY",
	"CZ",
	"DE",
	"DK",
	"EE",
	"ES",
	"FI",
	"FR",
	"GR",
	"HR",
	"HU",
	"IE",
	"IS",
	"IT",
	"LI",
	"LT",
	"LU",
	"LV",
	"MT",
	"NL",
	"NO",
	"PL",
	"PT",
	"RO",
	"SE",
	"SI",
	"SK",
]);

const EUROPASS_ORDER: MarketSectionKey[] = [
	"summary",
	"experience",
	"education",
	"languages",
	"skills",
	"certifications",
	"projects",
	"volunteer",
	"awards",
	"publications",
	"interests",
	"profiles",
	"references",
];

/** A country's profile with the Europass CV's headings, order, paper and date style. */
function europassProfile(profile: MarketResumeProfile): MarketResumeProfile {
	const titles = { ...profile.sections.titles };
	// Only the Europass heading counts as matching, so "Profile" is proposed as "About me".
	const set = (key: MarketSectionKey, preferred: string) => {
		titles[key] = { preferred, accepted: [preferred] };
	};
	set("summary", "About me");
	set("experience", "Work experience");
	set("education", "Education and training");
	set("languages", "Language skills");
	set("skills", "Skills");
	return {
		...profile,
		paper: "a4",
		dateFormats: ["numeric", ...profile.dateFormats.filter((format) => format !== "numeric")],
		sections: { ...profile.sections, titles, order: { student: EUROPASS_ORDER, experienced: EUROPASS_ORDER } },
	};
}

export type MarketPresetOptions = {
	careerStage?: CareerStage;
	/**
	 * Use the EU's Europass CV headings and order instead of the country's own (EU and EEA countries only): "About me",
	 * "Work experience", "Education and training", "Language skills". Paper and dates follow Europass (A4, numeric).
	 */
	europass?: boolean;
	now?: Date;
	defaultSectionTitle?: (key: MarketSectionKey) => string | undefined;
};

export type MarketPreset = {
	country: string;
	stage: CareerStage;
	/** Changes to accept or reject one by one, in a fixed order: paper, dates, photo, references, titles, order. */
	proposals: MarketProposal[];
	/** What already matches the market, in plain words, so the person sees nothing was missed. */
	alreadyMatching: string[];
	/** What the preset deliberately left alone, and why. */
	notes: string[];
};

/**
 * The changes that would make a resume follow a country's conventions: paper size, date style, hiding a photo or a
 * references list where they're not the custom, section names and section order. Every change is a proposal; none is
 * applied here. It only hides and renames, never deletes, and each proposal can be reverted
 * (`revertMarketProposal`). It never touches the interface or resume language, residence or any fact about the person.
 */
export function applyMarketPreset(
	resume: ResumeData,
	country: string,
	options: MarketPresetOptions = {},
): MarketPreset {
	const stage = options.careerStage ?? inferCareerStage(resume, options.now);
	const code = country.trim().toUpperCase();
	const countryProfile = marketResumeProfileFor(code);
	const preset: MarketPreset = { country: code, stage, proposals: [], alreadyMatching: [], notes: [] };
	if (!countryProfile) {
		preset.notes.push(`There are no resume conventions for ${code} yet, so nothing was proposed.`);
		return preset;
	}
	const europass = Boolean(options.europass) && EUROPASS_COUNTRIES.has(code);
	const profile = europass ? europassProfile(countryProfile) : countryProfile;
	if (europass)
		preset.notes.push(
			"Europass headings and order only. The Europass design itself is made on europass.europa.eu; this resume keeps its own template.",
		);
	const place = placeName(code);
	const { page } = resume.metadata;

	if (page.format === profile.paper || page.format === "free-form") {
		preset.alreadyMatching.push(page.format === "free-form" ? "Paper size (free-form, left as is)" : "Paper size");
	} else
		preset.proposals.push(
			setPageFormatProposal(
				resume,
				profile.paper,
				[code],
				`${profile.paper === "letter" ? "US Letter" : "A4"} is the paper size in ${place}.`,
			),
		);

	if (page.dateFormat && profile.dateFormats.includes(page.dateFormat)) preset.alreadyMatching.push("Date style");
	else
		preset.proposals.push(
			setDateFormatProposal(
				resume,
				profile.dateFormats[0] ?? "short",
				[code],
				`This is the usual date style in ${place}.`,
			),
		);

	const photoShown = !resume.picture.hidden && resume.picture.url.trim() !== "";
	if (profile.photo === "discouraged" && photoShown)
		preset.proposals.push(hidePhotoProposal(resume, [code], `A photo is not the convention in ${place}.`));
	else preset.alreadyMatching.push("Photo");
	if (profile.photo !== "discouraged" && !photoShown)
		preset.notes.push("A photo is common here but optional, so none was added. Add one yourself if you want.");

	if (profile.references === "omit" && visibleItems(resume, "references").length > 0)
		preset.proposals.push(
			setSectionHiddenProposal(
				resume,
				"references",
				true,
				[code],
				`Listing references is not the convention in ${place}. Hiding keeps what you wrote.`,
			),
		);
	else preset.alreadyMatching.push("References");

	if (isEnglish(resume)) {
		let renamed = 0;
		for (const key of Object.keys(profile.sections.titles) as MarketSectionKey[]) {
			if (
				key === "summary"
					? resume.summary.hidden || blockText(resume.summary.content) === ""
					: visibleItems(resume, key).length === 0
			)
				continue;
			const current = effectiveTitle(resume, key, options.defaultSectionTitle);
			const preferred = profile.sections.titles[key]?.preferred;
			if (!current || !preferred || !isKnownEnglishTitle(current) || titleAccepted(profile, key, current)) continue;
			preset.proposals.push(
				setSectionTitleProposal(resume, key, preferred, [code], `"${preferred}" is the usual heading in ${place}.`),
			);
			renamed++;
		}
		if (renamed === 0) preset.alreadyMatching.push("Section names");
		preset.notes.push("Section names you wrote yourself were left as they are.");
	} else
		preset.notes.push(
			"Section names were not changed because the resume isn't in English; titles are never translated automatically.",
		);

	const reorder = reorderSectionsProposal(
		resume,
		desiredOrder(profile, stage),
		[code],
		`This is the usual section order in ${place}. Nothing is removed and sections stay in their column.`,
	);
	if (reorder) preset.proposals.push(reorder);
	else preset.alreadyMatching.push("Section order");

	for (const note of profile.scopeNotes) preset.notes.push(note);
	preset.notes.push(
		"Personal details in the contact line are never changed by a preset; the check lists them for you to decide.",
	);
	return preset;
}
