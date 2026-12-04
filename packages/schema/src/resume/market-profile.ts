import z from "zod";
import { countryCodeSchema } from "@reactive-resume/utils/region";
import { dateFormatSchema } from "./dates";

/**
 * Resume conventions per target market: what a recruiter in that country usually expects to see. These are
 * **conventions, not law and not promises**: each rule carries a source note, every profile is marked unreviewed until
 * a local review confirms it (`docs/product-v6/resume-markets.md`), and the product only ever offers them as proposals
 * the person accepts or rejects. Nothing here describes a person; a target country never implies nationality,
 * residence or work authorization (D-009).
 */

/** How usual it is to include something in this market. */
export const conventionLevelSchema = z.enum(["expected", "common", "optional", "discouraged"]);
export type ConventionLevel = z.infer<typeof conventionLevelSchema>;

/** The sections the engine knows conventions for. Custom sections are never renamed or moved. */
export const marketSectionKeySchema = z.enum([
	"summary",
	"experience",
	"education",
	"skills",
	"projects",
	"languages",
	"certifications",
	"awards",
	"volunteer",
	"interests",
	"publications",
	"references",
	"profiles",
]);
export type MarketSectionKey = z.infer<typeof marketSectionKeySchema>;

export const careerStageSchema = z.enum(["student", "early", "experienced"]);
export type CareerStage = z.infer<typeof careerStageSchema>;

/** Details a resume can carry about the person that some markets expect and others (rightly) discourage. */
export const personalDetailKeySchema = z.enum(["dateOfBirth", "maritalStatus", "nationality", "gender", "nationalId"]);
export type PersonalDetailKey = z.infer<typeof personalDetailKeySchema>;

export const RULE_KEYS = [
	"documentTerm",
	"length",
	"paper",
	"photo",
	"personalDetails",
	"dateFormats",
	"spelling",
	"contact",
	"references",
	"sections",
	"workAuthorization",
	"availability",
	"summary",
	"extras",
	"atsNotes",
] as const;
export const ruleKeySchema = z.enum(RULE_KEYS);
export type RuleKey = z.infer<typeof ruleKeySchema>;

const pagesSchema = z.number().int().min(1).max(3);

const titleRuleSchema = z.strictObject({
	/** The English title to propose. Titles in other languages are the person's own; the engine never translates. */
	preferred: z.string().min(1),
	/** Other English titles that are just as usual here; these are never flagged. */
	accepted: z.array(z.string().min(1)),
});

export const marketExtraSchema = z.strictObject({
	id: z.string().min(1),
	label: z.string().min(1),
	/** What it is and why it appears, in plain words. Always optional for the person; never filled in by the product. */
	detail: z.string().min(1),
	level: conventionLevelSchema,
});

export const marketResumeProfileSchema = z.strictObject({
	country: countryCodeSchema,
	/** Always true: these are conventions that recruiters and career services describe, not legal requirements. */
	convention: z.literal(true),
	/** What the document is called: the English word and the local word. */
	documentTerm: z.strictObject({ english: z.enum(["resume", "CV"]), local: z.string().min(1) }),
	/** Usual length in pages by career stage, and a rough words-per-page used for a budget (not a hard limit). */
	length: z.strictObject({
		student: pagesSchema,
		early: pagesSchema,
		experienced: pagesSchema,
		wordsPerPage: z.number().int().min(300).max(800),
	}),
	paper: z.enum(["letter", "a4"]),
	photo: conventionLevelSchema,
	personalDetails: z.strictObject({
		dateOfBirth: conventionLevelSchema,
		maritalStatus: conventionLevelSchema,
		nationality: conventionLevelSchema,
		gender: conventionLevelSchema,
		nationalId: conventionLevelSchema,
	}),
	/** Date formats usual here, preferred first: "short" Mar 2022, "long" March 2022, "numeric" 03/2022, "iso" 2022-03. */
	dateFormats: z.array(dateFormatSchema).min(1),
	/** English spelling: "us" or "uk" variants, or "either" when both are normal (consistency still matters). */
	spelling: z.enum(["us", "uk", "either"]),
	contact: z.strictObject({
		phone: conventionLevelSchema,
		/** City (and region) in the contact line. */
		city: conventionLevelSchema,
		/** A full street address. */
		fullAddress: conventionLevelSchema,
		linkedin: conventionLevelSchema,
	}),
	/** "omit": leave references off; "on-request": a line saying they exist is fine; "list": naming referees is usual. */
	references: z.enum(["omit", "on-request", "list"]),
	sections: z.strictObject({
		titles: z.record(marketSectionKeySchema, titleRuleSchema),
		/** Section order when the person is a student, and otherwise. Sections not listed keep their place at the end. */
		order: z.strictObject({
			student: z.array(marketSectionKeySchema),
			experienced: z.array(marketSectionKeySchema),
		}),
		/** Sections usually present; a missing one is a question to the person, never generated content. */
		expected: z.strictObject({
			student: z.array(marketSectionKeySchema),
			early: z.array(marketSectionKeySchema),
			experienced: z.array(marketSectionKeySchema),
		}),
		/** Sections that readers here look for early (for example Languages in German-speaking markets). */
		prominent: z.array(marketSectionKeySchema),
	}),
	/** How common it is to state a work-authorization / permit line. The product never fills or infers it. */
	workAuthorization: z.enum(["common", "sometimes", "uncommon"]),
	/** Whether a notice period or earliest start date is usually stated. */
	availability: conventionLevelSchema,
	summary: z.strictObject({
		/** Over this many words a summary reads as long here. */
		maxWords: z.number().int().min(20).max(300),
		/** Whether a short summary, profile or objective is usual. */
		level: conventionLevelSchema,
	}),
	extras: z.array(marketExtraSchema),
	atsNotes: z.array(z.string().min(1)),
	/** What this engine does not cover for the market (for example a separate national form). */
	scopeNotes: z.array(z.string().min(1)),
	/** A source note for every rule: where the convention comes from and how firm it is. */
	basis: z.strictObject(
		Object.fromEntries(RULE_KEYS.map((key) => [key, z.string().min(10)])) as Record<RuleKey, z.ZodString>,
	),
	review: z.strictObject({
		status: z.literal("unreviewed"),
		/** Date the entry was written. Nobody local has confirmed it yet. */
		writtenOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
		verifyBeforeLaunch: z.array(z.string().min(1)).min(1),
	}),
});

export type MarketResumeProfile = z.infer<typeof marketResumeProfileSchema>;
export type MarketExtra = z.infer<typeof marketExtraSchema>;

// ---------------------------------------------------------------------------------------------------------------------
// Data. Written 2026-12-04 from general career-service and recruiter guidance; nobody local has reviewed it.
// ---------------------------------------------------------------------------------------------------------------------

type Title = z.infer<typeof titleRuleSchema>;
const title = (preferred: string, ...accepted: string[]): Title => ({ preferred, accepted });

const ENGLISH_ORDER_EXPERIENCED: MarketSectionKey[] = [
	"summary",
	"experience",
	"education",
	"skills",
	"projects",
	"certifications",
	"languages",
	"awards",
	"volunteer",
	"publications",
	"interests",
	"references",
	"profiles",
];
const ENGLISH_ORDER_STUDENT: MarketSectionKey[] = [
	"summary",
	"education",
	"experience",
	"projects",
	"skills",
	"certifications",
	"awards",
	"volunteer",
	"languages",
	"publications",
	"interests",
	"references",
	"profiles",
];
/** Languages right after Skills where they are read early. */
const withLanguagesProminent = (order: MarketSectionKey[]): MarketSectionKey[] => {
	const rest = order.filter((key) => key !== "languages");
	const at = rest.indexOf("skills");
	return [...rest.slice(0, at + 1), "languages", ...rest.slice(at + 1)];
};

const CORE_EXPECTED = {
	student: ["education", "skills"],
	early: ["experience", "education", "skills"],
	experienced: ["experience", "education", "skills"],
} satisfies Record<CareerStage, MarketSectionKey[]>;

const expectLanguages = {
	student: [...CORE_EXPECTED.student, "languages"],
	early: [...CORE_EXPECTED.early, "languages"],
	experienced: [...CORE_EXPECTED.experienced, "languages"],
} satisfies Record<CareerStage, MarketSectionKey[]>;

const basics = (): Record<string, Title> => ({
	education: title("Education"),
	skills: title("Skills", "Technical skills", "Key skills", "Core skills"),
	projects: title("Projects", "Selected projects", "Academic projects"),
	languages: title("Languages", "Language skills"),
	certifications: title("Certifications", "Licenses and certifications", "Licences and certifications"),
	interests: title("Interests", "Hobbies", "Interests and hobbies"),
	publications: title("Publications"),
	profiles: title("Links", "Profiles", "Online profiles"),
});

const PRACTICE =
	"Common practice described by university career services and recruiters in this market; a convention, not a rule.";
const NO_LAW = "A convention that varies by employer and industry; it is not a legal requirement on candidates.";
const ANTI_DISCRIMINATION =
	"Employers are generally discouraged from using age, marital status, gender or similar details in hiring, so career guidance advises leaving them off; a convention for candidates, not a legal requirement on them.";
const ID_NUMBERS =
	"Identity-document, tax and social-security numbers are a privacy and fraud risk and are not needed to apply; this is advice in every market.";
const LENGTH_BASIS =
	"One page for students and early-career, up to two for experienced people: the most widely repeated guidance. Word budget is a rough estimate (about 500 words per page), not a measurement of the rendered page.";
const DATE_BASIS =
	"Month and year in a single consistent style is the usual guidance; the specific style is a regional habit, not a requirement.";
const ATS_GENERIC =
	"Applicant tracking systems differ; plain structure, standard section names and real text (not images) help any reader, and nothing here guarantees a result.";
const UNVERIFIED_BASE = [
	"Have a recruiter or career adviser who works in this country confirm each rule.",
	"Confirm the photo, personal-details and references conventions against current local guidance and employment-law advice.",
	"Confirm the paper size, date style and section names with employers or career services.",
];

type Overrides = Partial<Omit<MarketResumeProfile, "country" | "convention" | "review" | "basis">> & {
	basis?: Partial<Record<RuleKey, string>>;
	verify?: string[];
};

const anglosphereDefaults = (country: string, overrides: Overrides): MarketResumeProfile => {
	const { basis, verify, ...rest } = overrides;
	const draft = {
		country,
		convention: true as const,
		documentTerm: { english: "resume" as const, local: "resume" },
		length: { student: 1, early: 1, experienced: 2, wordsPerPage: 500 },
		paper: "a4" as const,
		photo: "discouraged" as ConventionLevel,
		personalDetails: {
			dateOfBirth: "discouraged" as ConventionLevel,
			maritalStatus: "discouraged" as ConventionLevel,
			nationality: "discouraged" as ConventionLevel,
			gender: "discouraged" as ConventionLevel,
			nationalId: "discouraged" as ConventionLevel,
		},
		dateFormats: ["short", "long"] as ("short" | "long" | "numeric" | "iso")[],
		spelling: "uk" as const,
		contact: {
			phone: "expected" as ConventionLevel,
			city: "common" as ConventionLevel,
			fullAddress: "discouraged" as ConventionLevel,
			linkedin: "common" as ConventionLevel,
		},
		references: "omit" as const,
		sections: {
			titles: {
				...basics(),
				summary: title("Profile", "Personal statement", "Summary", "Professional summary"),
				experience: title(
					"Work experience",
					"Employment history",
					"Professional experience",
					"Experience",
					"Career history",
				),
				volunteer: title("Volunteering", "Volunteer experience", "Community involvement"),
				awards: title("Awards", "Honours and awards", "Honors and awards"),
				references: title("References", "Referees"),
			} as Record<MarketSectionKey, Title>,
			order: { student: ENGLISH_ORDER_STUDENT, experienced: ENGLISH_ORDER_EXPERIENCED },
			expected: CORE_EXPECTED,
			prominent: [] as MarketSectionKey[],
		},
		workAuthorization: "sometimes" as const,
		availability: "optional" as ConventionLevel,
		summary: { maxWords: 90, level: "common" as ConventionLevel },
		extras: [] as MarketExtra[],
		atsNotes: [ATS_GENERIC],
		scopeNotes: [] as string[],
		basis: {
			documentTerm: "Naming from market guidance: the English word people here use for the document.",
			length: LENGTH_BASIS,
			paper: "Standard paper size in this market's printing and PDF habits.",
			photo: `Photos are usually left off because of anti-discrimination norms. ${NO_LAW}`,
			personalDetails: `${ANTI_DISCRIMINATION} ${ID_NUMBERS}`,
			dateFormats: DATE_BASIS,
			spelling: "Local English spelling; consistency within one document matters more than the variant.",
			contact: `Phone and email are expected; a street address is not needed. ${PRACTICE}`,
			references: `References are provided when an employer asks, not listed up front. ${PRACTICE}`,
			sections: `Section names and order follow typical career-service templates. ${PRACTICE}`,
			workAuthorization: `Some people state their status to pre-empt questions; application forms usually ask anyway. ${NO_LAW}`,
			availability: PRACTICE,
			summary: `A short profile of a few lines is usual; long summaries get skimmed. ${PRACTICE}`,
			extras: PRACTICE,
			atsNotes: ATS_GENERIC,
		} as Record<RuleKey, string>,
		review: {
			status: "unreviewed" as const,
			writtenOn: "2026-12-04",
			verifyBeforeLaunch: [...UNVERIFIED_BASE, ...(verify ?? [])],
		},
	};
	const merged = { ...draft, ...rest, basis: { ...draft.basis, ...basis } };
	return marketResumeProfileSchema.parse(merged);
};

const US_TITLES: Record<MarketSectionKey, Title> = {
	...(basics() as Record<MarketSectionKey, Title>),
	summary: title("Summary", "Professional summary", "Profile", "Objective"),
	experience: title("Experience", "Work experience", "Professional experience", "Employment", "Work history"),
	volunteer: title("Volunteer experience", "Volunteering", "Community involvement"),
	awards: title("Honors and awards", "Awards", "Honours and awards"),
	references: title("References"),
};

const CONTINENTAL_TITLES = (experience: Title): Record<MarketSectionKey, Title> => ({
	...(basics() as Record<MarketSectionKey, Title>),
	summary: title("Profile", "Summary", "Professional summary", "About me"),
	experience,
	education: title("Education", "Education and training"),
	volunteer: title("Volunteering", "Volunteer experience"),
	awards: title("Awards", "Honors and awards"),
	references: title("References"),
});

const NUMERIC_FIRST = ["numeric", "short", "long"] as ("short" | "long" | "numeric" | "iso")[];

const DE_LIKE_PERSONAL = {
	dateOfBirth: "optional",
	maritalStatus: "optional",
	nationality: "optional",
	gender: "discouraged",
	nationalId: "discouraged",
} satisfies MarketResumeProfile["personalDetails"];

export const MARKET_RESUME_PROFILES: readonly MarketResumeProfile[] = [
	anglosphereDefaults("US", {
		documentTerm: { english: "resume", local: "resume" },
		paper: "letter",
		spelling: "us",
		sections: {
			titles: US_TITLES,
			order: { student: ENGLISH_ORDER_STUDENT, experienced: ENGLISH_ORDER_EXPERIENCED },
			expected: CORE_EXPECTED,
			prominent: [],
		},
		summary: { maxWords: 70, level: "optional" },
		extras: [
			{
				id: "no-objective",
				label: "Objective statement",
				detail:
					"An 'objective' line is dated here; a short summary of what you offer reads better, and is optional for students.",
				level: "discouraged",
			},
		],
		workAuthorization: "sometimes",
		basis: {
			documentTerm: "US usage: a job application document is called a resume; a CV means a longer academic document.",
			paper: "US Letter (8.5 x 11 in) is the standard paper size in the US.",
			photo: `US employers avoid photos because of anti-discrimination law and practice; many recruiters discard resumes with one. ${NO_LAW}`,
			personalDetails: `EEOC-style guidance discourages employers from using age, marital status or gender; applicants are advised to leave them off. ${NO_LAW}`,
			spelling: "US English.",
			workAuthorization: `Status is normally asked in the application form; some international candidates add one factual line. ${NO_LAW}`,
		},
		verify: [
			"US employers cannot ask for several of these details; have counsel confirm the product copy for the personal-details advice.",
		],
	}),
	anglosphereDefaults("CA", {
		paper: "letter",
		// Canadian spelling mixes -our (colour) with -ize; both families are normal, so only consistency is checked.
		spelling: "either",
		length: { student: 1, early: 1, experienced: 2, wordsPerPage: 500 },
		sections: {
			titles: {
				...US_TITLES,
				experience: title("Work experience", "Experience", "Professional experience", "Employment history"),
			},
			order: { student: ENGLISH_ORDER_STUDENT, experienced: ENGLISH_ORDER_EXPERIENCED },
			expected: CORE_EXPECTED,
			prominent: [],
		},
		extras: [
			{
				id: "french-language",
				label: "French / English level",
				detail:
					"Bilingual ability is valued in many Canadian roles. If you speak French, a Languages entry with your honest level helps; skip it if it is not true.",
				level: "optional",
			},
		],
		basis: {
			documentTerm: "Canadian usage: 'resume' in English Canada; Quebec French uses 'CV'.",
			paper: "US Letter is the standard paper size in Canada.",
			photo: `Canadian employers generally avoid photos because of human-rights norms. ${NO_LAW}`,
			personalDetails: `Canadian human-rights guidance discourages employers from using these details; applicants are advised to leave them off. ${NO_LAW}`,
			spelling: "Canadian English mixes British and American spellings, so either family is fine if used consistently.",
		},
	}),
	anglosphereDefaults("GB", {
		documentTerm: { english: "CV", local: "CV" },
		spelling: "uk",
		references: "omit",
		workAuthorization: "sometimes",
		availability: "common",
		basis: {
			documentTerm: "UK usage: CV is the word for the job application document.",
			paper: "A4 is the standard paper size.",
			photo: `UK employers advise against photos; most applications are checked without them. ${NO_LAW}`,
			personalDetails: `Equality Act-style practice discourages using age, marital status or gender in hiring; candidates are advised to leave them off. ${NO_LAW}`,
			spelling: "British English.",
			availability: `A notice period or earliest start date is often stated in UK applications. ${PRACTICE}`,
			workAuthorization: `Right-to-work is checked at offer stage and usually asked in forms; some candidates add one factual line. ${NO_LAW}`,
		},
	}),
	anglosphereDefaults("IE", {
		documentTerm: { english: "CV", local: "CV" },
		spelling: "uk",
		availability: "common",
		basis: {
			documentTerm: "Irish usage: CV is the word for the job application document.",
			photo: `Irish employers advise against photos. ${NO_LAW}`,
			personalDetails: `Employment-equality practice discourages these details; candidates are advised to leave them off. ${NO_LAW}`,
			spelling: "Irish English follows British spelling.",
			availability: `A notice period or earliest start date is often stated. ${PRACTICE}`,
		},
	}),
	anglosphereDefaults("AU", {
		spelling: "uk",
		references: "list",
		length: { student: 1, early: 2, experienced: 3, wordsPerPage: 500 },
		sections: {
			titles: {
				...(basics() as Record<MarketSectionKey, Title>),
				summary: title("Career summary", "Professional summary", "Profile", "Summary", "Career objective"),
				experience: title(
					"Employment history",
					"Work experience",
					"Career history",
					"Professional experience",
					"Experience",
				),
				education: title("Education", "Education and qualifications", "Qualifications"),
				volunteer: title("Volunteering", "Volunteer experience"),
				awards: title("Awards", "Honours and awards"),
				references: title("Referees", "References"),
			},
			order: { student: ENGLISH_ORDER_STUDENT, experienced: ENGLISH_ORDER_EXPERIENCED },
			expected: CORE_EXPECTED,
			prominent: [],
		},
		basis: {
			length:
				"Australian guidance often allows two to three pages for experienced people, and two for early career; more tolerant than US/UK. A rough word budget, not a limit.",
			references: `Naming two referees (with their permission) is usual in Australia. ${PRACTICE}`,
			photo: `Australian employers advise against photos. ${NO_LAW}`,
			personalDetails: `Anti-discrimination law leads to guidance against these details; candidates are advised to leave them off. ${NO_LAW}`,
			spelling: "Australian English follows British spelling.",
		},
		verify: ["Confirm the 2-3 page tolerance with Australian career services."],
	}),
	anglosphereDefaults("NZ", {
		documentTerm: { english: "CV", local: "CV" },
		spelling: "uk",
		references: "list",
		length: { student: 1, early: 2, experienced: 3, wordsPerPage: 500 },
		basis: {
			documentTerm: "New Zealand usage: CV.",
			length:
				"New Zealand guidance commonly allows two to three pages for experienced people. A rough word budget, not a limit.",
			references: `Naming referees (with their permission) is usual in New Zealand. ${PRACTICE}`,
			photo: `New Zealand employers advise against photos. ${NO_LAW}`,
			personalDetails: `Human-rights guidance discourages these details; candidates are advised to leave them off. ${NO_LAW}`,
			spelling: "New Zealand English follows British spelling.",
		},
		verify: ["Confirm the 2-3 page tolerance with New Zealand career services."],
	}),
	anglosphereDefaults("DE", {
		documentTerm: { english: "CV", local: "Lebenslauf" },
		photo: "common",
		personalDetails: DE_LIKE_PERSONAL,
		dateFormats: NUMERIC_FIRST,
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "common", linkedin: "common" },
		references: "omit",
		sections: {
			titles: CONTINENTAL_TITLES(
				title("Work experience", "Professional experience", "Experience", "Employment history"),
			),
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: expectLanguages,
			prominent: ["languages"],
		},
		workAuthorization: "sometimes",
		availability: "common",
		summary: { maxWords: 70, level: "optional" },
		extras: [
			{
				id: "place-date-signature",
				label: "Place, date and signature",
				detail:
					"A German CV traditionally ends with the place, date and a signature. It is optional today and mostly kept on printed or formal applications.",
				level: "optional",
			},
			{
				id: "tabular",
				label: "Tabular, reverse-chronological layout",
				detail:
					"The 'tabellarischer Lebenslauf' lists dates on the left and details on the right, newest first, with no gaps unexplained.",
				level: "common",
			},
		],
		atsNotes: [
			ATS_GENERIC,
			"Applications are often one combined PDF (cover letter, CV, certificates); keep a clear file name.",
		],
		scopeNotes: [],
		basis: {
			documentTerm: "German usage: Lebenslauf (CV in English-language applications).",
			length: "Two pages is the common ceiling; early career often one to two. A rough word budget, not a limit.",
			photo: `A photo (Bewerbungsfoto) is still common but optional; legal advice says employers cannot require it. ${NO_LAW}`,
			personalDetails: `Birth date, nationality and marital status were traditional in the 'Persönliche Daten' block and are now optional; the General Equal Treatment Act (AGG) discourages employers from relying on them. Advice is shifting toward leaving them off. ${NO_LAW}`,
			dateFormats: `Month/year numerals (03/2022) are customary in German CVs. ${DATE_BASIS}`,
			spelling: "English CVs in Germany use either variant; keep one consistent.",
			contact: `Phone and a city are expected; a full address is still common. ${PRACTICE}`,
			references: `References are not listed on the CV; employers rely on work references (Arbeitszeugnisse) as separate documents. ${PRACTICE}`,
			sections: `Languages are read early in German-speaking markets, with levels (CEFR) stated. ${PRACTICE}`,
			workAuthorization: `Candidates who need a permit often state it so employers can plan; optional. ${NO_LAW}`,
			availability: `Earliest start or notice period (Verfügbarkeit / Kündigungsfrist) is commonly stated. ${PRACTICE}`,
			extras: PRACTICE,
		},
		verify: ["Confirm current German advice on photos and personal details with a local recruiter."],
	}),
	anglosphereDefaults("FR", {
		documentTerm: { english: "CV", local: "CV (curriculum vitae)" },
		length: { student: 1, early: 1, experienced: 2, wordsPerPage: 500 },
		photo: "common",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "discouraged",
			nationality: "optional",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: NUMERIC_FIRST,
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "omit",
		sections: {
			titles: {
				...CONTINENTAL_TITLES(title("Professional experience", "Work experience", "Experience")),
				summary: title("Profile", "Summary", "Professional summary", "About me"),
			},
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: {
				student: [...CORE_EXPECTED.student, "languages"],
				early: [...CORE_EXPECTED.early, "languages"],
				experienced: [...CORE_EXPECTED.experienced, "languages"],
			},
			prominent: [],
		},
		workAuthorization: "sometimes",
		availability: "common",
		summary: { maxWords: 60, level: "common" },
		extras: [
			{
				id: "accroche",
				label: "Short tagline (titre / accroche)",
				detail: "A one-line title under the name describing the role you seek is usual; keep it truthful.",
				level: "common",
			},
			{
				id: "interests",
				label: "Interests",
				detail: "A short interests line is customary and can help conversation; optional.",
				level: "common",
			},
		],
		basis: {
			documentTerm: "French usage: CV.",
			length: "One page is strongly preferred for juniors; two at most for experienced people. A rough word budget.",
			photo: `A photo is common but optional; employers cannot require it, and practice is declining. ${NO_LAW}`,
			personalDetails: `Age and nationality are sometimes shown; marital status and gender are discouraged under French anti-discrimination law. ${NO_LAW}`,
			dateFormats: `Month/year numerals (03/2022) are common. ${DATE_BASIS}`,
			spelling: "English CVs in France use either variant; keep one consistent.",
			contact: `Phone, email and city are expected. ${PRACTICE}`,
			references: PRACTICE,
			sections: `Experience is titled 'Expériences professionnelles' in French; English CVs use 'Professional experience'. ${PRACTICE}`,
			workAuthorization: NO_LAW,
			availability: PRACTICE,
			summary: PRACTICE,
			extras: PRACTICE,
		},
	}),
	anglosphereDefaults("NL", {
		documentTerm: { english: "CV", local: "CV" },
		photo: "optional",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "discouraged",
			nationality: "optional",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: ["short", "numeric", "long"],
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "omit",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: { student: ENGLISH_ORDER_STUDENT, experienced: ENGLISH_ORDER_EXPERIENCED },
			expected: CORE_EXPECTED,
			prominent: [],
		},
		availability: "common",
		summary: { maxWords: 80, level: "common" },
		basis: {
			documentTerm: "Dutch usage: CV.",
			photo: `A photo is optional; many Dutch employers prefer none. ${NO_LAW}`,
			personalDetails: `Dutch equal-treatment practice discourages marital status and gender; birth date and nationality are sometimes shown. ${NO_LAW}`,
			spelling: "English CVs in the Netherlands use either variant; keep one consistent.",
			availability: `Notice period or start date is often stated. ${PRACTICE}`,
		},
	}),
	anglosphereDefaults("ES", {
		documentTerm: { english: "CV", local: "currículum vitae" },
		photo: "common",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "optional",
			nationality: "optional",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: NUMERIC_FIRST,
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "omit",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: expectLanguages,
			prominent: ["languages"],
		},
		availability: "common",
		basis: {
			documentTerm: "Spanish usage: currículum (vitae), CV in English.",
			photo: `A photo is common but optional. ${NO_LAW}`,
			personalDetails: `Date of birth and nationality are often shown and marital status sometimes; guidance is shifting toward fewer. ${NO_LAW}`,
			dateFormats: `Month/year numerals are common. ${DATE_BASIS}`,
			spelling: "English CVs in Spain use either variant; keep one consistent.",
			sections: `Languages with levels are read early. ${PRACTICE}`,
			availability: PRACTICE,
		},
	}),
	anglosphereDefaults("IT", {
		documentTerm: { english: "CV", local: "curriculum vitae" },
		photo: "common",
		personalDetails: {
			dateOfBirth: "common",
			maritalStatus: "optional",
			nationality: "common",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: NUMERIC_FIRST,
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "omit",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: expectLanguages,
			prominent: ["languages"],
		},
		extras: [
			{
				id: "privacy-consent",
				label: "Data-processing consent line",
				detail:
					"Italian CVs often end with a line authorising the processing of personal data (GDPR). It is customary, and wording and need should be confirmed locally. Add it only if you choose to.",
				level: "common",
			},
			{
				id: "europass",
				label: "Europass format",
				detail: "Europass is a common template in Italy and the EU; a normal layout is accepted by many employers.",
				level: "optional",
			},
		],
		basis: {
			documentTerm: "Italian usage: curriculum vitae, CV in English.",
			photo: `A photo is common but optional. ${NO_LAW}`,
			personalDetails: `Birth date and nationality are often shown; marital status less so. ${NO_LAW}`,
			dateFormats: `Month/year numerals are common. ${DATE_BASIS}`,
			spelling: "English CVs in Italy use either variant; keep one consistent.",
			sections: `Languages with levels are read early. ${PRACTICE}`,
			extras: PRACTICE,
		},
		verify: ["Have Italian counsel confirm the data-processing consent line and when it is expected."],
	}),
	anglosphereDefaults("SE", {
		documentTerm: { english: "CV", local: "CV" },
		photo: "optional",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "discouraged",
			nationality: "discouraged",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: ["iso", "short", "numeric"],
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "list",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Employment", "Experience")),
			order: { student: ENGLISH_ORDER_STUDENT, experienced: ENGLISH_ORDER_EXPERIENCED },
			expected: CORE_EXPECTED,
			prominent: [],
		},
		availability: "common",
		basis: {
			documentTerm: "Swedish usage: CV.",
			photo: `A photo is optional. ${NO_LAW}`,
			personalDetails: `Swedish discrimination law leads to advice against marital status, gender and nationality. ${NO_LAW}`,
			dateFormats: `Year-month (2022-03) is the Swedish habit. ${DATE_BASIS}`,
			spelling: "English CVs in Sweden use either variant; keep one consistent.",
			references: `Referees are often listed or noted as available on request. ${PRACTICE}`,
		},
	}),
	anglosphereDefaults("CH", {
		documentTerm: { english: "CV", local: "Lebenslauf / CV" },
		photo: "common",
		personalDetails: {
			dateOfBirth: "common",
			maritalStatus: "optional",
			nationality: "common",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: NUMERIC_FIRST,
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "common", linkedin: "common" },
		references: "list",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: expectLanguages,
			prominent: ["languages"],
		},
		workAuthorization: "common",
		availability: "common",
		extras: [
			{
				id: "permit",
				label: "Permit / work status",
				detail:
					"Swiss CVs often state nationality and, for non-Swiss residents, the permit type. State only what is true; leave it out if unsure.",
				level: "common",
			},
		],
		basis: {
			documentTerm: "Swiss usage: Lebenslauf / CV / curriculum vitae depending on language region.",
			length: "Two pages is typical; more is tolerated for senior roles. A rough word budget.",
			photo: `A photo is common in Switzerland, though optional. ${NO_LAW}`,
			personalDetails: `Birth date and nationality are commonly shown, plus permit type for foreign candidates. ${NO_LAW}`,
			dateFormats: `Month/year numerals are common. ${DATE_BASIS}`,
			spelling: "English CVs in Switzerland use either variant; keep one consistent.",
			references: `Referees are often named (with permission) or noted as available. ${PRACTICE}`,
			sections: `Languages with levels are read early in a multilingual country. ${PRACTICE}`,
			workAuthorization: `Permit status is relevant and commonly stated; it is never inferred here. ${NO_LAW}`,
			extras: PRACTICE,
		},
	}),
	anglosphereDefaults("IN", {
		documentTerm: { english: "resume", local: "resume / CV" },
		length: { student: 1, early: 1, experienced: 2, wordsPerPage: 500 },
		photo: "common",
		personalDetails: {
			dateOfBirth: "common",
			maritalStatus: "common",
			nationality: "common",
			gender: "optional",
			nationalId: "discouraged",
		},
		dateFormats: ["short", "numeric", "long"],
		spelling: "uk",
		contact: { phone: "expected", city: "expected", fullAddress: "common", linkedin: "common" },
		references: "on-request",
		sections: {
			titles: {
				...(basics() as Record<MarketSectionKey, Title>),
				summary: title("Career objective", "Objective", "Professional summary", "Summary", "Profile"),
				experience: title("Work experience", "Professional experience", "Experience", "Internships"),
				education: title("Education", "Academic qualifications", "Educational qualifications"),
				volunteer: title("Volunteering", "Extracurricular activities", "Volunteer experience"),
				awards: title("Achievements", "Awards", "Awards and achievements"),
				references: title("References"),
			},
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: expectLanguages,
			prominent: ["languages"],
		},
		workAuthorization: "uncommon",
		availability: "common",
		summary: { maxWords: 70, level: "common" },
		extras: [
			{
				id: "objective",
				label: "Career objective",
				detail: "A short objective is common on fresher resumes. Write it in your own words; it is optional.",
				level: "common",
			},
			{
				id: "declaration",
				label: "Declaration line",
				detail:
					"Some Indian resumes end with a declaration ('I hereby declare that the details above are true...') with place and date. It is traditional and optional; add it only if you want it.",
				level: "optional",
			},
		],
		basis: {
			documentTerm: "Indian usage: 'resume' in corporate hiring, 'CV' in academic settings; both are understood.",
			photo: `Photos are common on traditional resumes, though many corporate and technology employers do not need them. ${NO_LAW}`,
			personalDetails: `A 'personal details' block with date of birth, nationality and marital status is traditional; it is increasingly optional. Identity numbers (Aadhaar, PAN, passport) should never be listed. ${NO_LAW}`,
			dateFormats: `Month and year styles vary; consistency matters more. ${DATE_BASIS}`,
			spelling: "Indian English follows British spelling.",
			references: `'References available on request' (or none) is usual. ${PRACTICE}`,
			sections: `A career objective leads freshers; languages and academic details are prominent. ${PRACTICE}`,
			workAuthorization: `Domestic hiring rarely states it; people applying from abroad may. ${NO_LAW}`,
			availability: `Notice period is a standard question and often shown. ${PRACTICE}`,
			summary: PRACTICE,
			extras: PRACTICE,
		},
	}),
	anglosphereDefaults("AE", {
		documentTerm: { english: "CV", local: "CV" },
		length: { student: 1, early: 2, experienced: 2, wordsPerPage: 500 },
		photo: "common",
		personalDetails: {
			dateOfBirth: "common",
			maritalStatus: "common",
			nationality: "common",
			gender: "optional",
			nationalId: "discouraged",
		},
		dateFormats: ["short", "numeric", "long"],
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "on-request",
		sections: {
			titles: {
				...(basics() as Record<MarketSectionKey, Title>),
				summary: title("Professional summary", "Profile", "Summary", "Career objective"),
				experience: title("Professional experience", "Work experience", "Experience"),
				education: title("Education"),
				volunteer: title("Volunteering", "Volunteer experience"),
				awards: title("Awards"),
				references: title("References"),
			},
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: expectLanguages,
			prominent: ["languages"],
		},
		workAuthorization: "common",
		availability: "common",
		extras: [
			{
				id: "visa-status",
				label: "Visa / residency status",
				detail:
					"UAE CVs often state visa or residency status, and notice period. State only what is true; leave it out if unsure.",
				level: "common",
			},
		],
		basis: {
			documentTerm: "UAE usage: CV.",
			photo: `A professional photo is common on UAE CVs, though not required. ${NO_LAW}`,
			personalDetails: `Nationality, birth date and marital status are often shown. ${NO_LAW}`,
			spelling: "UAE employers read both variants; keep one consistent.",
			references: `'References available on request' is usual. ${PRACTICE}`,
			sections: `Languages (often Arabic and English) are read early. ${PRACTICE}`,
			workAuthorization: `Visa status and notice period are commonly stated because they decide hiring logistics; never inferred. ${NO_LAW}`,
			availability: PRACTICE,
			extras: PRACTICE,
		},
		verify: ["Confirm current local photo and personal-details norms; they vary by employer and emirate."],
	}),
	anglosphereDefaults("SG", {
		length: { student: 1, early: 2, experienced: 2, wordsPerPage: 500 },
		photo: "optional",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "optional",
			nationality: "common",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: ["short", "long", "numeric"],
		spelling: "uk",
		contact: { phone: "expected", city: "optional", fullAddress: "optional", linkedin: "common" },
		references: "on-request",
		sections: {
			titles: {
				...(basics() as Record<MarketSectionKey, Title>),
				summary: title("Profile", "Professional summary", "Summary", "Career objective"),
				experience: title("Work experience", "Professional experience", "Experience", "Employment history"),
				education: title("Education"),
				volunteer: title("Volunteering", "Volunteer experience", "Co-curricular activities"),
				awards: title("Awards"),
				references: title("References", "Referees"),
			},
			order: { student: ENGLISH_ORDER_STUDENT, experienced: ENGLISH_ORDER_EXPERIENCED },
			expected: CORE_EXPECTED,
			prominent: [],
		},
		workAuthorization: "common",
		availability: "common",
		extras: [
			{
				id: "work-pass",
				label: "Citizenship / pass status",
				detail:
					"Singapore resumes often state whether the person is a citizen, permanent resident or holds a pass, because it affects hiring. State only what is true; leave it out if unsure.",
				level: "common",
			},
		],
		basis: {
			documentTerm: "Singapore usage: 'resume' is most common; CV is also understood.",
			photo: `A photo is optional and less common in corporate hiring. ${NO_LAW}`,
			personalDetails: `Nationality or residency status is commonly stated; birth date and marital status are optional. ${NO_LAW}`,
			spelling: "Singapore English follows British spelling.",
			references: `'References available on request' is usual. ${PRACTICE}`,
			workAuthorization: `Citizen, PR or pass status affects hiring and is commonly stated; never inferred. ${NO_LAW}`,
			availability: `Notice period is often stated. ${PRACTICE}`,
			extras: PRACTICE,
		},
	}),
	anglosphereDefaults("JP", {
		documentTerm: { english: "CV", local: "履歴書 / 職務経歴書" },
		length: { student: 1, early: 2, experienced: 2, wordsPerPage: 500 },
		photo: "optional",
		personalDetails: {
			dateOfBirth: "common",
			maritalStatus: "optional",
			nationality: "optional",
			gender: "optional",
			nationalId: "discouraged",
		},
		dateFormats: ["iso", "numeric", "short"],
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "common", linkedin: "optional" },
		references: "omit",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Work history", "Experience")),
			order: { student: ENGLISH_ORDER_STUDENT, experienced: ENGLISH_ORDER_EXPERIENCED },
			expected: CORE_EXPECTED,
			prominent: [],
		},
		workAuthorization: "sometimes",
		availability: "optional",
		extras: [
			{
				id: "rirekisho",
				label: "Rirekisho (履歴書) form",
				detail:
					"Japanese employers often ask for two documents: a standard-format rirekisho (with photo and personal details) and a free-form shokumu keirekisho (work history). This product prepares only the free-form work history; the rirekisho form is not supported.",
				level: "common",
			},
		],
		scopeNotes: [
			"The rirekisho (履歴書) is a separate fixed-format form and is out of scope. These rules apply to the free-form work-history document (職務経歴書) or an English CV for foreign-company roles.",
		],
		basis: {
			documentTerm: "Japanese usage: 履歴書 (rirekisho, form) plus 職務経歴書 (shokumu keirekisho, work history).",
			photo: `A photo belongs on the rirekisho form, which this product does not make; it is optional on a free-form work history. ${NO_LAW}`,
			personalDetails: `Birth date is part of the rirekisho and commonly shown; other details are optional. ${NO_LAW}`,
			dateFormats: `Year-month styles (2022-03 / 2022/03) are common in the work-history document. ${DATE_BASIS}`,
			spelling: "English CVs for Japanese employers use either variant; keep one consistent.",
			references: PRACTICE,
			extras: PRACTICE,
		},
		verify: [
			"Have a Japanese recruiter confirm which documents are expected and whether a rirekisho export is needed.",
		],
	}),
	anglosphereDefaults("AT", {
		documentTerm: { english: "CV", local: "Lebenslauf" },
		photo: "common",
		personalDetails: DE_LIKE_PERSONAL,
		dateFormats: NUMERIC_FIRST,
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "omit",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: expectLanguages,
			prominent: ["languages"],
		},
		availability: "common",
		extras: [
			{
				id: "europass",
				label: "Europass format",
				detail:
					"The EU's Europass CV layout is widely recognised here, especially for public-sector and cross-border applications; a plain CV is equally accepted.",
				level: "optional",
			},
		],
		basis: {
			documentTerm: "Austrian usage: Lebenslauf (CV in English-language applications).",
			photo: `A photo is still common in Austria but optional; employers cannot require it. ${NO_LAW}`,
			personalDetails: `Birth date, nationality and marital status are traditional in Austria and now optional; equal-treatment law discourages employers from relying on them. ${NO_LAW}`,
			dateFormats: `Month/year numerals (03/2022) are common. ${DATE_BASIS}`,
			spelling: "English CVs here use either variant; keep one consistent.",
			sections: `Languages with levels (CEFR) are read early in this market. ${PRACTICE}`,
			availability: PRACTICE,
			extras: PRACTICE,
		},
		verify: [
			"Written from German-speaking guidance; confirm Austrian specifics (photo, personal details) with a local recruiter.",
		],
	}),
	anglosphereDefaults("BE", {
		documentTerm: { english: "CV", local: "CV" },
		photo: "optional",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "discouraged",
			nationality: "optional",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: NUMERIC_FIRST,
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "omit",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: expectLanguages,
			prominent: ["languages"],
		},
		availability: "common",
		extras: [
			{
				id: "europass",
				label: "Europass format",
				detail:
					"The EU's Europass CV layout is widely recognised here, especially for public-sector and cross-border applications; a plain CV is equally accepted.",
				level: "optional",
			},
		],
		basis: {
			documentTerm: "Belgian usage: CV (in Dutch, French or English).",
			photo: `A photo is optional; practice differs between regions and employers. ${NO_LAW}`,
			personalDetails: `Birth date and nationality are sometimes shown; marital status and gender are discouraged under Belgian anti-discrimination law. ${NO_LAW}`,
			dateFormats: `Month/year numerals (03/2022) are common. ${DATE_BASIS}`,
			spelling: "English CVs here use either variant; keep one consistent.",
			sections: `Languages with levels (CEFR) are read early in this market. ${PRACTICE}`,
			availability: PRACTICE,
			extras: PRACTICE,
		},
		verify: ["Written from Dutch and French guidance; confirm Flemish and Walloon practice separately."],
	}),
	anglosphereDefaults("LU", {
		documentTerm: { english: "CV", local: "CV" },
		photo: "optional",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "discouraged",
			nationality: "common",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: NUMERIC_FIRST,
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "omit",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: expectLanguages,
			prominent: ["languages"],
		},
		availability: "common",
		extras: [
			{
				id: "europass",
				label: "Europass format",
				detail:
					"The EU's Europass CV layout is widely recognised here, especially for public-sector and cross-border applications; a plain CV is equally accepted.",
				level: "optional",
			},
		],
		basis: {
			documentTerm: "Luxembourg usage: CV, often in French, German or English.",
			photo: `A photo is optional. ${NO_LAW}`,
			personalDetails: `Nationality is often stated because of cross-border work and permits; marital status and gender are discouraged. ${NO_LAW}`,
			dateFormats: `Month/year numerals (03/2022) are common. ${DATE_BASIS}`,
			spelling: "English CVs here use either variant; keep one consistent.",
			sections: `Languages with levels (CEFR) are read early in this market. ${PRACTICE}`,
			availability: PRACTICE,
			extras: PRACTICE,
		},
		verify: [
			"Written from French and German guidance; confirm Luxembourg practice, including which language to write in.",
		],
	}),
	anglosphereDefaults("PL", {
		documentTerm: { english: "CV", local: "CV" },
		photo: "common",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "discouraged",
			nationality: "optional",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: NUMERIC_FIRST,
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "omit",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: expectLanguages,
			prominent: ["languages"],
		},
		availability: "common",
		extras: [
			{
				id: "gdpr-clause",
				label: "Data-processing clause (klauzula RODO)",
				detail:
					"Polish CVs often end with a sentence agreeing to the processing of personal data for recruitment (GDPR, RODO in Polish). It is customary; employers may give their own wording. Add it only if you choose to.",
				level: "common",
			},
			{
				id: "europass",
				label: "Europass format",
				detail:
					"The EU's Europass CV layout is widely recognised here, especially for public-sector and cross-border applications; a plain CV is equally accepted.",
				level: "optional",
			},
		],
		basis: {
			documentTerm: "Polish usage: CV.",
			photo: `A photo is common in Poland but optional. ${NO_LAW}`,
			personalDetails: `Birth date is sometimes shown; marital status and gender are discouraged. ${NO_LAW}`,
			dateFormats: `Month/year numerals (03/2022) are common. ${DATE_BASIS}`,
			spelling: "English CVs here use either variant; keep one consistent.",
			sections: `Languages with levels (CEFR) are read early in this market. ${PRACTICE}`,
			availability: PRACTICE,
			extras: PRACTICE,
		},
		verify: ["Confirm current Polish practice on the data-processing clause and photos with a local recruiter."],
	}),
	anglosphereDefaults("PT", {
		documentTerm: { english: "CV", local: "CV" },
		photo: "common",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "optional",
			nationality: "optional",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: NUMERIC_FIRST,
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "omit",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: {
				student: withLanguagesProminent(ENGLISH_ORDER_STUDENT),
				experienced: withLanguagesProminent(ENGLISH_ORDER_EXPERIENCED),
			},
			expected: expectLanguages,
			prominent: ["languages"],
		},
		availability: "common",
		extras: [
			{
				id: "europass",
				label: "Europass format",
				detail:
					"The EU's Europass CV layout is widely recognised here, especially for public-sector and cross-border applications; a plain CV is equally accepted.",
				level: "optional",
			},
		],
		basis: {
			documentTerm: "Portuguese usage: currículo (CV in English).",
			photo: `A photo is common in Portugal but optional. ${NO_LAW}`,
			personalDetails: `Birth date and nationality are often shown, marital status sometimes; guidance is moving toward fewer details. ${NO_LAW}`,
			dateFormats: `Month/year numerals (03/2022) are common. ${DATE_BASIS}`,
			spelling: "English CVs here use either variant; keep one consistent.",
			sections: `Languages with levels (CEFR) are read early in this market. ${PRACTICE}`,
			availability: PRACTICE,
			extras: PRACTICE,
		},
		verify: ["Written from Spanish and EU guidance; confirm Portuguese practice with a local recruiter."],
	}),
	anglosphereDefaults("DK", {
		documentTerm: { english: "CV", local: "CV" },
		photo: "optional",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "discouraged",
			nationality: "discouraged",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: ["short", "numeric", "iso"],
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "list",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: { student: ENGLISH_ORDER_STUDENT, experienced: ENGLISH_ORDER_EXPERIENCED },
			expected: CORE_EXPECTED,
			prominent: [],
		},
		availability: "common",
		basis: {
			documentTerm: "Danish usage: CV.",
			photo: `A photo is optional and many employers prefer none. ${NO_LAW}`,
			personalDetails: `Equal-treatment law in the Nordic countries leads career guidance to advise leaving out marital status, gender and nationality. ${NO_LAW}`,
			dateFormats: `Day-month-year (03.2022) or a short month name is common. ${DATE_BASIS}`,
			spelling: "English CVs here use either variant; keep one consistent.",
			references: `Referees are often listed, or noted as available on request. ${PRACTICE}`,
			availability: `A start date or notice period is often stated. ${PRACTICE}`,
		},
		verify: [
			"Written from Nordic guidance in general, not from Danish sources: confirm Danish practice, including whether to add a photo and a short personal profile.",
		],
	}),
	anglosphereDefaults("FI", {
		documentTerm: { english: "CV", local: "CV / ansioluettelo" },
		photo: "optional",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "discouraged",
			nationality: "discouraged",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: ["short", "numeric", "iso"],
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "list",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: { student: ENGLISH_ORDER_STUDENT, experienced: ENGLISH_ORDER_EXPERIENCED },
			expected: CORE_EXPECTED,
			prominent: [],
		},
		availability: "common",
		basis: {
			documentTerm: "Finnish usage: CV.",
			photo: `A photo is optional and many employers prefer none. ${NO_LAW}`,
			personalDetails: `Equal-treatment law in the Nordic countries leads career guidance to advise leaving out marital status, gender and nationality. ${NO_LAW}`,
			dateFormats: `Month and year as numerals (3/2022) or a short month name is common. ${DATE_BASIS}`,
			spelling: "English CVs here use either variant; keep one consistent.",
			references: `Referees are often listed, or noted as available on request. ${PRACTICE}`,
			availability: `A start date or notice period is often stated. ${PRACTICE}`,
		},
		verify: [
			"Written from Nordic guidance in general, not from Finnish sources: confirm Finnish practice with a local career service.",
		],
	}),
	anglosphereDefaults("NO", {
		documentTerm: { english: "CV", local: "CV" },
		photo: "optional",
		personalDetails: {
			dateOfBirth: "optional",
			maritalStatus: "discouraged",
			nationality: "discouraged",
			gender: "discouraged",
			nationalId: "discouraged",
		},
		dateFormats: ["short", "numeric", "iso"],
		spelling: "either",
		contact: { phone: "expected", city: "expected", fullAddress: "optional", linkedin: "common" },
		references: "list",
		sections: {
			titles: CONTINENTAL_TITLES(title("Work experience", "Professional experience", "Experience")),
			order: { student: ENGLISH_ORDER_STUDENT, experienced: ENGLISH_ORDER_EXPERIENCED },
			expected: CORE_EXPECTED,
			prominent: [],
		},
		availability: "common",
		basis: {
			documentTerm: "Norwegian usage: CV.",
			photo: `A photo is optional and many employers prefer none. ${NO_LAW}`,
			personalDetails: `Equal-treatment law in the Nordic countries leads career guidance to advise leaving out marital status, gender and nationality. ${NO_LAW}`,
			dateFormats: `Month and year as numerals or a short month name is common. ${DATE_BASIS}`,
			spelling: "English CVs here use either variant; keep one consistent.",
			references: `Referees are often listed, or noted as available on request. ${PRACTICE}`,
			availability: `A start date or notice period is often stated. ${PRACTICE}`,
		},
		verify: [
			"Written from Nordic guidance in general, not from Norwegian sources: confirm Norwegian practice with a local career service.",
		],
	}),
];

/** Every country with resume conventions, in the order above. */
export const MARKET_RESUME_COUNTRIES: readonly string[] = MARKET_RESUME_PROFILES.map((profile) => profile.country);

/** The resume conventions for a target country, or undefined when none are written (not an error). */
export const marketResumeProfileFor = (country: string | null | undefined): MarketResumeProfile | undefined =>
	country ? MARKET_RESUME_PROFILES.find((profile) => profile.country === country) : undefined;

/** The English title lookup used when a section has no custom title: what the editor's English heading says. */
export const DEFAULT_ENGLISH_SECTION_TITLES: Readonly<Record<MarketSectionKey, string>> = {
	summary: "Summary",
	experience: "Experience",
	education: "Education",
	skills: "Skills",
	projects: "Projects",
	languages: "Languages",
	certifications: "Certifications",
	awards: "Awards",
	volunteer: "Volunteering",
	interests: "Interests",
	publications: "Publications",
	references: "References",
	profiles: "Profiles",
};
