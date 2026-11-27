/** Product-v3 contracts: employers, email status suggestions, outreach, portfolio, repository evidence, readiness. */
import { z } from "zod";
import { guideFindingSchema } from "./guide";

export const applicationStatusValueSchema = z.enum(["saved", "applied", "screening", "interview", "offer", "closed"]);
const idSchema = z.string().min(1).max(64);
const line = (max: number) => z.string().trim().max(max);
const required = (max: number) => z.string().trim().min(1).max(max);
const webUrl = z
	.url()
	.max(2000)
	.refine((value) => /^https?:\/\//i.test(value), "Use an http or https address.");

// Employers

export const employerSummarySchema = z.object({
	key: z.string(),
	name: z.string(),
	openRoles: z.number().int(),
	earlyCareerRoles: z.number().int(),
	countries: z.array(z.string()),
	sources: z.array(z.string()),
	lastCheckedAt: z.string().nullable(),
	following: z.boolean(),
	isStartup: z.boolean(),
	hasNote: z.boolean(),
	isSample: z.boolean(),
});
export type EmployerSummary = z.infer<typeof employerSummarySchema>;

export const employerListSchema = z.object({
	employers: z.array(employerSummarySchema),
	/** Every employer this server has read a listing for, before the filters. */
	totalKnown: z.number().int(),
});

export const employerDetailSchema = employerSummarySchema.extend({
	note: z.string(),
	roles: z.array(
		z.object({
			id: z.string(),
			title: z.string(),
			place: z.string(),
			country: z.string().nullable(),
			kind: z.enum(["job", "internship"]),
			deadline: z.string().nullable(),
			source: z.string(),
			lastCheckedAt: z.string(),
			listingUrl: z.string(),
		}),
	),
	applications: z.array(z.object({ id: z.string(), role: z.string(), status: applicationStatusValueSchema })),
});

export const employerKeySchema = z.string().min(1).max(200);
export const employerFilterSchema = z.strictObject({
	query: line(100).default(""),
	followingOnly: z.boolean().default(false),
	earlyCareerOnly: z.boolean().default(false),
	startupOnly: z.boolean().default(false),
});
export const employerNoteInputSchema = z.strictObject({
	key: employerKeySchema,
	note: line(4000),
	isStartup: z.boolean(),
});
export const employerFollowInputSchema = z.strictObject({ key: employerKeySchema, following: z.boolean() });

// Application updates from a pasted message

export const MAX_PASTED_MESSAGE = 20_000;
export const statusSignalSchema = z.object({
	id: z.string(),
	suggestedStatus: applicationStatusValueSchema,
	evidence: z.string(),
	senderDomain: z.string().nullable(),
	subject: z.string().nullable(),
	application: z
		.object({ id: z.string(), company: z.string(), role: z.string(), status: applicationStatusValueSchema })
		.nullable(),
	state: z.enum(["pending", "applied", "dismissed"]),
	appliedStatus: applicationStatusValueSchema.nullable(),
	createdAt: z.string(),
});
export type StatusSignal = z.infer<typeof statusSignalSchema>;
export const pastedMessageInputSchema = z.strictObject({ message: required(MAX_PASTED_MESSAGE) });
export const pastedMessageResultSchema = z.object({
	/** Null when nothing in the message clearly says the application moved. Nothing is stored then. */
	signal: statusSignalSchema.nullable(),
});
export const confirmSignalInputSchema = z.strictObject({
	id: idSchema,
	applicationId: idSchema,
	status: applicationStatusValueSchema,
});

// Outreach. There is deliberately no send operation anywhere in these contracts.

export const DAILY_OUTREACH_APPROVALS = 10;
export const contactRelationshipSchema = z.enum([
	"recruiter",
	"hiring-manager",
	"employee",
	"alumni",
	"friend",
	"mentor",
	"other",
]);
export type ContactRelationship = z.infer<typeof contactRelationshipSchema>;
export const referralStatusSchema = z.enum(["none", "to-ask", "asked", "agreed", "referred", "declined"]);
export type ReferralStatus = z.infer<typeof referralStatusSchema>;

const contactFields = {
	name: required(120),
	role: line(120).default(""),
	company: required(160),
	relationship: contactRelationshipSchema.default("other"),
	referral: referralStatusSchema.default("none"),
	nextFollowUpOn: z.iso.date().nullable().default(null),
	note: line(2000).default(""),
	/** Kept as the person typed it. lol never opens or reads it. */
	profileUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(500)]).default(""),
	/** Only needed to draft an email. */
	email: z.union([z.literal(""), z.email().max(254)]).default(""),
	emailSource: line(500).default(""),
	/** The person's own statement that this address is right and they may write to it. */
	confirmed: z.boolean().default(false),
};
export const outreachContactInputSchema = z.strictObject(contactFields);
export type OutreachContactInput = z.input<typeof outreachContactInputSchema>;
export const outreachContactUpdateSchema = z.strictObject({ id: idSchema, ...contactFields });
export type OutreachContactUpdate = z.input<typeof outreachContactUpdateSchema>;
export const outreachDraftSchema = z.object({
	id: z.string(),
	applicationId: z.string().nullable(),
	subject: z.string(),
	body: z.string(),
	approvedAt: z.string().nullable(),
	sentAt: z.string().nullable(),
	/** Identifies the exact text on screen; approval must name it. */
	payloadHash: z.string(),
	blockers: z.array(
		z.enum(["no-address", "placeholder", "suppressed", "replied", "daily-limit", "empty", "already-sent"]),
	),
});
export type OutreachDraft = z.infer<typeof outreachDraftSchema>;
export const outreachContactSchema = z.object({
	id: z.string(),
	name: z.string(),
	role: z.string(),
	company: z.string(),
	/** Null until the person adds and confirms an address. */
	email: z.string().nullable(),
	emailSource: z.string(),
	confirmedAt: z.string().nullable(),
	relationship: contactRelationshipSchema,
	referral: referralStatusSchema,
	nextFollowUpOn: z.string().nullable(),
	note: z.string(),
	profileUrl: z.string(),
	repliedAt: z.string().nullable(),
	suppressed: z.boolean(),
	drafts: z.array(outreachDraftSchema),
});
export type OutreachContact = z.infer<typeof outreachContactSchema>;
export const outreachOverviewSchema = z.object({
	contacts: z.array(outreachContactSchema),
	/** People already named on the person's applications and not yet in the contact book. */
	candidates: z.array(
		z.object({ name: z.string(), role: z.string(), company: z.string(), email: z.string(), applicationId: z.string() }),
	),
	approvalsLeftToday: z.number().int().nonnegative(),
	/** Always false: no provider, no legal review and no owner approval exist. */
	sendingAvailable: z.literal(false),
});
export const outreachDraftInputSchema = z.strictObject({
	contactId: idSchema,
	applicationId: idSchema.nullable().default(null),
	factIds: z.array(idSchema).max(3).default([]),
});
export const outreachDraftUpdateSchema = z.strictObject({
	id: idSchema,
	subject: required(200),
	body: required(5000),
});
export const outreachApproveSchema = z.strictObject({ id: idSchema, payloadHash: z.string().length(64) });
export const idInputSchema = z.strictObject({ id: idSchema });
export const contactFlagSchema = z.strictObject({ id: idSchema, value: z.boolean() });

// Portfolio

export const portfolioTemplateSchema = z.enum(["plain", "editorial"]);
export const portfolioItemSchema = z.strictObject({
	id: idSchema,
	title: line(160),
	text: line(2000),
	link: z.union([z.literal(""), webUrl]).default(""),
	/** Where the words came from. "typed" means the person wrote them here. */
	source: z.strictObject({ kind: z.enum(["fact", "repository", "typed"]), id: z.string().max(64).default("") }),
});
export const portfolioSectionSchema = z.strictObject({
	id: idSchema,
	title: required(80),
	visible: z.boolean(),
	items: z.array(portfolioItemSchema).max(40),
});
export const portfolioDataSchema = z.strictObject({
	title: required(120),
	headline: line(200),
	about: line(3000),
	template: portfolioTemplateSchema,
	sections: z.array(portfolioSectionSchema).max(12),
});
export type PortfolioData = z.infer<typeof portfolioDataSchema>;
export type PortfolioSection = z.infer<typeof portfolioSectionSchema>;
export const portfolioSchema = z.object({
	portfolio: portfolioDataSchema.extend({ updatedAt: z.string() }).nullable(),
	/** What a new portfolio can be built from. */
	facts: z.array(z.object({ id: z.string(), text: z.string(), category: z.string() })),
	repositories: z.array(z.object({ id: z.string(), name: z.string(), url: z.string(), description: z.string() })),
});
export const portfolioGenerateSchema = z.strictObject({
	title: required(120),
	factIds: z.array(idSchema).max(60),
	repositoryIds: z.array(idSchema).max(20),
});

// Repository evidence

export const repositoryInputSchema = z.strictObject({
	url: z
		.url()
		.max(300)
		.refine((value) => /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}\/?$/.test(value), {
			message: "Use the address of one repository, like https://github.com/name/project.",
		}),
	description: line(500).default(""),
	languages: z.array(required(40)).max(12).default([]),
	topics: z.array(required(50)).max(30).default([]),
	readme: line(8000).default(""),
	/** How the person gave these details: typed, or read in their browser from files they chose. */
	source: z.enum(["typed", "files"]).default("typed"),
});
export const repositorySchema = z.object({
	id: z.string(),
	url: z.string(),
	name: z.string(),
	description: z.string(),
	languages: z.array(z.string()),
	topics: z.array(z.string()),
	readme: z.string(),
	source: z.enum(["typed", "files", "github-api"]),
	readAt: z.string().nullable(),
	updatedAt: z.string(),
	/** Skills the repository's own words support, each with those words. */
	skills: z.array(z.object({ skill: z.string(), from: z.enum(["language", "topic", "readme"]), quote: z.string() })),
});
export type EvidenceRepository = z.infer<typeof repositorySchema>;
export const evidenceOverviewSchema = z.object({
	repositories: z.array(repositorySchema),
	/** Whether this server may read GitHub when asked. Off unless the operator switches it on. */
	readerAvailable: z.boolean(),
});
export const readRepositorySchema = z.strictObject({ url: repositoryInputSchema.shape.url });

// Readiness centre

export const readinessOverviewSchema = z.object({
	applications: z.array(
		z.object({
			id: z.string(),
			company: z.string(),
			role: z.string(),
			deadline: z.string().nullable(),
			earlyCareer: z.boolean(),
			fix: z.number().int(),
			check: z.number().int(),
			top: guideFindingSchema.nullable(),
		}),
	),
	deadlines: z.array(
		z.object({
			date: z.string(),
			kind: z.enum(["application", "saved-listing", "offer", "follow-up"]),
			id: z.string(),
			company: z.string(),
			title: z.string(),
			earlyCareer: z.boolean(),
		}),
	),
	gaps: z.array(
		z.object({
			skill: z.string(),
			/** The applications whose fit check named it. */
			applications: z.array(z.object({ id: z.string(), company: z.string() })),
			resources: z.array(z.object({ id: z.string(), url: z.string(), note: z.string(), done: z.boolean() })),
		}),
	),
});
export type ReadinessOverview = z.infer<typeof readinessOverviewSchema>;
export const skillResourceInputSchema = z.strictObject({
	skill: required(200),
	url: webUrl,
	note: line(300).default(""),
});

// Credits

export const creditSummarySchema = z.object({
	/** Null: this server sets no monthly credit limit. */
	allowance: z.number().int().positive().nullable(),
	used: z.number().int().nonnegative(),
	resetsAt: z.string(),
	categories: z.array(
		z.object({
			category: z.enum(["light", "standard", "heavy"]),
			weight: z.number().int(),
			requests: z.number().int(),
			credits: z.number().int(),
		}),
	),
});
export type CreditSummary = z.infer<typeof creditSummarySchema>;
