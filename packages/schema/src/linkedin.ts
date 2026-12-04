import z from "zod";
import { countryCodeSchema } from "@reactive-resume/utils/region";

/**
 * Contracts for the LinkedIn coach (D-078). The person's LinkedIn text arrives from their browser as untrusted data
 * (an export they downloaded or text they pasted); nothing is read from LinkedIn and nothing is stored. Field limits
 * bound the request, not the profile.
 */
const text = (max: number) => z.string().max(max);

export const linkedinSectionSchema = z.enum([
	"headline",
	"about",
	"experience",
	"skills",
	"education",
	"featured",
	"photo",
	"url",
	"settings",
]);

export const linkedinStageSchema = z.enum(["student", "early", "switcher", "experienced"]);

export const linkedinProfileInputSchema = z.object({
	headline: text(1000),
	about: text(10_000),
	experience: z
		.array(
			z.object({
				id: z.string().min(1).max(100),
				title: text(300),
				company: text(300),
				period: text(100),
				description: text(10_000),
			}),
		)
		.max(40),
	skills: z.array(text(200)).max(200),
	education: z
		.array(z.object({ id: z.string().min(1).max(100), school: text(300), degree: text(300), description: text(5000) }))
		.max(20),
	customUrl: text(300),
	location: text(300),
	self: z.object({
		photo: z.boolean(),
		photoClear: z.boolean(),
		banner: z.boolean(),
		featured: z.number().int().min(0).max(100),
		openToWorkReviewed: z.boolean(),
	}),
});

export const linkedinCoachContextSchema = z.object({
	targetRoles: z.array(z.string()),
	locations: z.array(z.string()),
	/** Target employment countries the person chose, first is primary. */
	countries: z.array(countryCodeSchema),
	/** Terms from the person's own saved postings, most shared first. */
	keywords: z.array(z.object({ term: z.string(), postings: z.number().int() })),
	/** How many saved postings the keywords were read from. */
	postings: z.number().int(),
});

export const coachProposalSchema = z.object({
	id: z.string(),
	section: linkedinSectionSchema,
	entryId: z.string().optional(),
	label: z.string(),
	before: z.string(),
	after: z.string(),
	why: z.enum([
		"headline.fromResume",
		"headline.student",
		"headline.target",
		"about.fromResume",
		"experience.fromResume",
		"skills.fromResume",
		"skills.listing",
		"education.fromResume",
		"ai",
	]),
	reasonText: z.string().optional(),
	source: z.enum(["resume", "ai"]),
	questions: z.array(
		z.object({
			code: z.enum(["metric.entry", "metric.about", "who.about", "outcome.entry"]),
			params: z.record(z.string(), z.string()),
		}),
	),
	unsupported: z.array(
		z.object({
			kind: z.enum(["employer", "title", "date", "figure", "skill", "responsibility", "term"]),
			text: z.string(),
		}),
	),
});

export const linkedinRewriteInputSchema = z.object({
	profile: linkedinProfileInputSchema,
	/** Which section to propose for; an experience entry is named by `entryId`. */
	section: linkedinSectionSchema,
	entryId: z.string().max(100).optional(),
	/** One of the person's own resumes to build from. Owned and not in the trash, or the request fails. */
	resumeId: z.string().min(1).optional(),
	stage: linkedinStageSchema.default("early"),
	/** What the person said when asked for a figure or an outcome. Their words, used as given. */
	answer: text(1000).optional(),
	/** Ask the person's AI provider too. Without a provider, or when false, only the resume-based proposals come back. */
	useAi: z.boolean().default(false),
	aiProviderId: z.string().optional(),
});

export const linkedinRewriteOutputSchema = z.object({
	proposals: z.array(coachProposalSchema),
	/** Whether a model was asked. False when AI is off, not set up, or failed; the resume-based proposals still come back. */
	usedAi: z.boolean(),
	/** Why AI was not used, when it was asked for. */
	aiSkipped: z.enum(["not-requested", "no-provider", "failed"]).optional(),
});

export type LinkedinProfileInput = z.infer<typeof linkedinProfileInputSchema>;
export type LinkedinRewriteInput = z.infer<typeof linkedinRewriteInputSchema>;
export type LinkedinRewriteOutput = z.infer<typeof linkedinRewriteOutputSchema>;
export type LinkedinCoachContext = z.infer<typeof linkedinCoachContextSchema>;
