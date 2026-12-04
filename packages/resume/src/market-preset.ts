import type { MarketProposal } from "./market-proposal";
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { CareerStage, MarketSectionKey } from "@reactive-resume/schema/resume/market-profile";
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

export type MarketPresetOptions = {
	careerStage?: CareerStage;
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
	const profile = marketResumeProfileFor(code);
	const preset: MarketPreset = { country: code, stage, proposals: [], alreadyMatching: [], notes: [] };
	if (!profile) {
		preset.notes.push(`There are no resume conventions for ${code} yet, so nothing was proposed.`);
		return preset;
	}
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
