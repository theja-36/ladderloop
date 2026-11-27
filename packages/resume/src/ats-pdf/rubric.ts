/**
 * What lol's resume checks measure, and what they do not. Two separate rubrics, never merged into one number.
 *
 * Neither is a model of any employer's applicant tracking system. Employers run many systems, configured differently,
 * and none publishes how it ranks or filters. These checks find things that make a file hard for *software in general*
 * to read, and show how a resume's wording lines up with a posting's. They cannot say a resume will pass a screen.
 */
export const ATS_RUBRICS = {
	parsing: {
		id: "lol-pdf-parse",
		version: 1,
		measures:
			"Whether the words in the PDF can be recovered in reading order: a text layer exists, fonts and characters decode, columns do not scramble order, headings and contact details can be found.",
		doesNotMeasure: [
			"Whether any particular employer's system accepts the file",
			"The quality or suitability of the content",
			"Whether a recruiter or a person would shortlist the resume",
		],
		/** A 0-100 integer inside this rubric only. Blockers cap it; tips never count toward it. */
		scoreMeaning:
			"A reading-difficulty indicator for this rubric. It is not a pass mark and not comparable across rubrics.",
	},
	alignment: {
		id: "lol-jd-terms",
		version: 1,
		measures:
			"Which skill and requirement terms in a pasted job description also appear, after normalising spelling and common aliases, in the resume text.",
		doesNotMeasure: [
			"Whether the person has the skill: a missing term may simply be untrue for them, and a present term may be overstated",
			"How an employer weighs any term",
			"Anything about the job description beyond the text pasted in",
		],
		/** Coverage is a ratio of listed terms found. It is never added to the parsing indicator. */
		scoreMeaning: "A share of listed terms found in the resume text. Terms the person marks not true are left out.",
	},
} as const;

export type AtsRubricKey = keyof typeof ATS_RUBRICS;
