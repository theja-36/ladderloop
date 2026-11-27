/**
 * The contextual guide (docs/strategy/guide-and-readiness.md). A finding is a suggestion with its reason and its
 * source. It blocks nothing, changes nothing and is never produced by a model.
 */
import z from "zod";

export const guideRuleSchema = z.enum([
	// One application
	"deadline-passed",
	"deadline-soon",
	"listing-closed",
	"listing-stale",
	"already-applied",
	"posting-text-missing",
	"posting-link-missing",
	"fit-not-checked",
	"fit-gaps",
	"sponsorship-denied",
	"sponsorship-unknown",
	"sponsorship-stated",
	"resume-missing",
	"resume-contact-missing",
	"resume-placeholder",
	"letter-placeholder",
	"letter-other-company",
	"letter-company-missing",
	"answers-yourself",
	// Setting up
	"setup-incomplete",
	"no-resume",
	"no-saved-search",
	"no-application",
]);
export type GuideRule = z.infer<typeof guideRuleSchema>;

/** "fix": likely a mistake. "check": worth a look before sending. "note": information. */
export const guideLevelSchema = z.enum(["fix", "check", "note"]);
export type GuideLevel = z.infer<typeof guideLevelSchema>;

/** What the finding was read from, so a person can go and see for themselves. */
export const guideBasisSchema = z.enum([
	"your-application",
	"your-resume",
	"your-letter",
	"your-profile",
	"your-fit-check",
	"the-posting",
	"the-listing",
	"your-account",
]);
export type GuideBasis = z.infer<typeof guideBasisSchema>;

export const guideTargetSchema = z.enum([
	"details",
	"apply",
	"fit",
	"resume",
	"letter",
	"discover",
	"setup",
	"documents",
]);
export type GuideTarget = z.infer<typeof guideTargetSchema>;

export const guideFindingSchema = z.strictObject({
	rule: guideRuleSchema,
	level: guideLevelSchema,
	basis: guideBasisSchema,
	target: guideTargetSchema.nullable(),
	/** Short values the sentence needs: a date, a company, a count, or words quoted from the source. */
	detail: z.string().max(400).nullable(),
});
export type GuideFinding = z.infer<typeof guideFindingSchema>;

export const guideReadinessSchema = z.strictObject({
	findings: z.array(guideFindingSchema),
	/** Findings the person set aside, so they can bring them back. */
	dismissed: z.array(guideFindingSchema),
});
export type GuideReadiness = z.infer<typeof guideReadinessSchema>;

export const guideNextSchema = z.strictObject({
	next: guideFindingSchema
		.extend({
			/** The application the finding is about; null for setting-up steps. */
			application: z.strictObject({ id: z.string(), company: z.string(), role: z.string() }).nullable(),
		})
		.nullable(),
});
export type GuideNext = z.infer<typeof guideNextSchema>;

/** "account" for setting-up steps, otherwise the application's id. */
export const guideScopeSchema = z.string().min(1).max(64);
