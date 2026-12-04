import z from "zod";
import { timezoneSchema } from "@reactive-resume/utils/timezone";
import { dismissReasonSchema } from "./listings";
import { templateSchema } from "./templates";

/**
 * Autopilot (docs/decisions.md D-077, D-082): it finds matches, prepares each application and queues it "ready for
 * review". It never submits, never signs in anywhere and never answers visa, authorisation, demographic or
 * disability questions. These are the contracts the Today screen, Settings and the inbox use.
 */

export const AUTOPILOT_KINDS = ["full-time", "part-time", "internship", "contract"] as const;
export const autopilotKindSchema = z.enum(AUTOPILOT_KINDS);
export type AutopilotKind = z.infer<typeof autopilotKindSchema>;

/**
 * There is no match score (product rule). Strength only says how many of the person's own criteria a listing meets:
 * `any` passes the saved search; `good` also needs no unmet criterion; `strong` also needs at least four met and at
 * most one the listing does not say.
 */
export const autopilotStrengthSchema = z.enum(["any", "good", "strong"]);
export type AutopilotStrength = z.infer<typeof autopilotStrengthSchema>;

export const AUTOPILOT_DEFAULTS = {
	enabled: false,
	maxPerDay: 10,
	minStrength: "good" as AutopilotStrength,
	kinds: [...AUTOPILOT_KINDS] as AutopilotKind[],
	countries: [] as string[],
	onlySponsorRegister: false,
} as const;
export const AUTOPILOT_MAX_PER_DAY = 25;

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time like 22:00.");
export const autopilotQuietHoursSchema = z.strictObject({
	enabled: z.boolean(),
	start: clock,
	end: clock,
	timezone: timezoneSchema,
});
export type AutopilotQuietHours = z.infer<typeof autopilotQuietHoursSchema>;

export const autopilotExclusionSchema = z.strictObject({ norm: z.string().max(200), label: z.string().max(200) });
export type AutopilotExclusion = z.infer<typeof autopilotExclusionSchema>;

/**
 * Sending by email (D-084). Only for postings that ask for applications by email, from the person's own connected
 * Gmail, after a consent given in a signed-in session. `consentAt` null means it never sends, whatever `enabled` says.
 */
export const autopilotAutoSendSchema = z.strictObject({
	enabled: z.boolean(),
	/** Lowest match score (0-100, rubric lol-jd-terms) a packet needs to be sent. */
	minMatch: z.number().int().min(30).max(100),
	/** Lowest format score (0-100, the editor's structure check) a packet needs to be sent. */
	minFormat: z.number().int().min(50).max(100),
	/** Email the person a copy of what was sent, with the skills that were added. */
	copyToMe: z.boolean(),
	consentAt: z.string().nullable(),
});
export type AutopilotAutoSend = z.infer<typeof autopilotAutoSendSchema>;
export const AUTOPILOT_AUTO_SEND_DEFAULTS: AutopilotAutoSend = {
	enabled: false,
	minMatch: 70,
	minFormat: 85,
	copyToMe: true,
	consentAt: null,
};

/** One polite follow-up in the same thread after `afterDays` without a reply (D-085). */
export const autopilotFollowUpSchema = z.strictObject({
	enabled: z.boolean(),
	afterDays: z.number().int().min(3).max(21),
	consentAt: z.string().nullable(),
});
export type AutopilotFollowUp = z.infer<typeof autopilotFollowUpSchema>;
export const AUTOPILOT_FOLLOW_UP_DEFAULTS: AutopilotFollowUp = { enabled: false, afterDays: 7, consentAt: null };

/** The consent wording the person agrees to; its version is stored with the consent. */
export const AUTOPILOT_SEND_CONSENT_VERSION = "2026-12-04";

export const autopilotSettingsSchema = z.strictObject({
	/** Off until the person turns it on. */
	enabled: z.boolean(),
	/** The kill switch: true means nothing is prepared or notified until the person resumes. */
	paused: z.boolean(),
	pausedAt: z.string().nullable(),
	maxPerDay: z.number().int().min(1).max(AUTOPILOT_MAX_PER_DAY),
	minStrength: autopilotStrengthSchema,
	kinds: z.array(autopilotKindSchema).min(1).max(4),
	countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(10),
	onlySponsorRegister: z.boolean(),
	quietHours: autopilotQuietHoursSchema,
	excludedEmployers: z.array(autopilotExclusionSchema).max(200),
	/** The resume design sent and scored; null keeps each resume's own. */
	template: templateSchema.nullable(),
	autoSend: autopilotAutoSendSchema,
	followUp: autopilotFollowUpSchema,
	/** A weekly reminder with the LinkedIn coach's list for the week. */
	linkedinWeekly: z.boolean(),
	lastRunAt: z.string().nullable(),
});
export type AutopilotSettings = z.infer<typeof autopilotSettingsSchema>;

export const autopilotSettingsInputSchema = z.strictObject({
	enabled: z.boolean().optional(),
	maxPerDay: autopilotSettingsSchema.shape.maxPerDay.optional(),
	minStrength: autopilotStrengthSchema.optional(),
	kinds: autopilotSettingsSchema.shape.kinds.optional(),
	countries: autopilotSettingsSchema.shape.countries.optional(),
	onlySponsorRegister: z.boolean().optional(),
	quietHours: autopilotQuietHoursSchema.optional(),
	/** Employers (by their `norm`) to take off the excluded list. */
	removeExcludedEmployers: z.array(z.string().max(200)).max(200).optional(),
	template: templateSchema.nullable().optional(),
	/** Turning sending on stores the consent; it needs a signed-in session and a connected Gmail. */
	autoSend: autopilotAutoSendSchema.omit({ consentAt: true }).partial().optional(),
	followUp: autopilotFollowUpSchema.omit({ consentAt: true }).partial().optional(),
	linkedinWeekly: z.boolean().optional(),
});

/** Why a listing was chosen, in the person's own terms. Shown as "Prepared because ...". */
export const autopilotWhySchema = z.strictObject({
	sentence: z.string(),
	searchNames: z.array(z.string()),
	strength: autopilotStrengthSchema,
	reasons: z.array(z.string()),
	gaps: z.array(z.string()),
	unknowns: z.array(z.string()),
	/** The sponsor-register fact for this employer, when one was found. Never a claim about the role. */
	sponsorRegister: z.string().nullable(),
});
export type AutopilotWhy = z.infer<typeof autopilotWhySchema>;

export const autopilotProposalSchema = z.strictObject({
	id: z.string(),
	kind: z.enum(["cover-letter", "resume-tailoring"]),
	status: z.enum(["pending", "accepted", "rejected"]),
	title: z.string(),
	/** Plain text. A cover letter may hold [bracketed] blanks that only the person can fill. */
	body: z.string(),
	/** A cover letter's HTML, used when it is accepted into a letter. Null for resume tailoring. */
	html: z.string().nullable(),
	/** Confirmed career facts the draft was built from. */
	factIds: z.array(z.string()),
	origin: z.enum(["local", "ai"]),
	/** Resume tailoring by AI: the tailored copy and the review thread whose edits still wait for the person. */
	resumeId: z.string().nullable(),
	threadId: z.string().nullable(),
});
export type AutopilotProposal = z.infer<typeof autopilotProposalSchema>;

export const autopilotQuestionSchema = z.strictObject({
	id: z.string(),
	kind: z.enum([
		"letter-reason",
		"letter-experience",
		"choose-resume",
		"application-profile",
		"queue-full",
		/** "Do you have SQL?": yes adds it to the person's confirmed skills (D-083). */
		"skill-confirm",
	]),
	/** The exact question the person has to answer. */
	text: z.string(),
	/** What the question is about, for skill-confirm: the posting's word for the skill. */
	subject: z.string().max(100).optional(),
	answered: z.boolean(),
	/** A blocking question keeps the item at "needs your input"; the others are asked but do not stop review. */
	blocking: z.boolean(),
});
export type AutopilotQuestion = z.infer<typeof autopilotQuestionSchema>;

/** Things autopilot never answers or does, shown with every item so the person knows what is left to them. */
export const AUTOPILOT_NEVER = [
	"Visa, work-authorisation and right-to-work questions",
	"Demographic, disability and other sensitive questions",
	"Sending the application: you do that on the employer's own page",
] as const;

export const autopilotItemStateSchema = z.enum(["ready", "needs-input", "dismissed"]);
export type AutopilotItemState = z.infer<typeof autopilotItemStateSchema>;

export const autopilotItemSchema = z.strictObject({
	id: z.string(),
	state: autopilotItemStateSchema,
	/** The apply queue's own state for the linked application, when it is queued. */
	queueState: z.enum(["needs-review", "approved", "taken", "recorded"]).nullable(),
	queueItemId: z.string().nullable(),
	applicationId: z.string().nullable(),
	listing: z.strictObject({
		id: z.string(),
		title: z.string(),
		company: z.string(),
		place: z.string().nullable(),
		listingUrl: z.string(),
	}),
	why: autopilotWhySchema,
	proposals: z.array(autopilotProposalSchema),
	questions: z.array(autopilotQuestionSchema),
	engine: z.enum(["local", "ai"]),
	/** For example "No AI provider is set up, so the drafts were written from your saved facts without a model." */
	note: z.string().nullable(),
	never: z.array(z.string()),
	dismissReason: z.string().nullable(),
	preparedAt: z.string(),
	/** The two scores the send decision uses, and what tailoring added (D-083). Null for items prepared before them. */
	scores: z
		.strictObject({
			match: z.number().int(),
			matchBefore: z.number().int(),
			format: z.number().int(),
			added: z.array(z.string()),
			toAsk: z.array(z.string()),
		})
		.nullable(),
	/** Set when autopilot sent it by email (D-084). */
	sent: z
		.strictObject({
			to: z.string(),
			at: z.string(),
			followUpAt: z.string().nullable(),
			replyAt: z.string().nullable(),
		})
		.nullable(),
	/** Why it was not sent by itself, when sending is on: the person then approves it as usual. */
	notSentBecause: z.string().nullable(),
});
export type AutopilotItem = z.infer<typeof autopilotItemSchema>;

export const autopilotCountsSchema = z.strictObject({
	enabled: z.boolean(),
	paused: z.boolean(),
	ready: z.number().int(),
	needsInput: z.number().int(),
	proposalsPending: z.number().int(),
	preparedToday: z.number().int(),
	maxPerDay: z.number().int(),
	remainingToday: z.number().int(),
	lastRunAt: z.string().nullable(),
});
export type AutopilotCounts = z.infer<typeof autopilotCountsSchema>;

export const autopilotInboxInputSchema = z.strictObject({
	state: autopilotItemStateSchema.optional(),
	limit: z.coerce.number().int().min(1).max(50).default(25),
});

export const autopilotDismissInputSchema = z.strictObject({
	id: z.string().min(1).max(64),
	reason: dismissReasonSchema,
	/** Teach the next run: stop preparing for this employer, or for this kind of role. */
	exclude: z.enum(["employer", "kind"]).optional(),
});

export const autopilotProposalDecisionSchema = z.strictObject({
	id: z.string().min(1).max(64),
	proposalId: z.string().min(1).max(64),
	decision: z.enum(["accept", "reject"]),
});

export const autopilotAnswerInputSchema = z.strictObject({
	id: z.string().min(1).max(64),
	questionId: z.string().min(1).max(64),
	/** letter-reason: the person's own sentences. choose-resume: one of their resume IDs. */
	answer: z.string().trim().min(1).max(2000),
});

export const autopilotRunResultSchema = z.strictObject({
	status: z.enum(["ran", "skipped"]),
	/** Why nothing ran: off, paused, quiet-hours, daily-limit, rate-limited. */
	reason: z.string().nullable(),
	prepared: z.number().int(),
	needsInput: z.number().int(),
	considered: z.number().int(),
});
export type AutopilotRunResult = z.infer<typeof autopilotRunResultSchema>;

export const autopilotReviewNextSchema = z.strictObject({
	/** The next item that needs a decision, oldest first, or null. Approving stays one packet at a time. */
	item: autopilotItemSchema.nullable(),
	remaining: z.number().int(),
});

/**
 * One definition of "waiting for the person's review", shared by the inbox list, its counts and Review next: prepared,
 * and not yet approved, taken or recorded as applied. Approved and finished packets live on the queue and in
 * Applications, not in the inbox.
 */
export const isAwaitingReview = (item: Pick<AutopilotItem, "state" | "queueState">): boolean =>
	item.state === "ready" && (item.queueState === "needs-review" || item.queueState === null);

/** Needs an answer from the person before it can go further; finished packets never ask. */
export const isAskingInput = (item: Pick<AutopilotItem, "state" | "queueState">): boolean =>
	item.state === "needs-input" && item.queueState !== "recorded" && item.queueState !== "taken";
