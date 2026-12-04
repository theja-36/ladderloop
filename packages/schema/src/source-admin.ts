import z from "zod";
import { approvalStatusSchema, EDITABLE_TERMS_STATUSES, EVIDENCE_KINDS } from "./job-sources";

/** The operator's job-source screen (docs/decisions.md D-087). Settings are shown only as set or not set. */
export const sourceAdminViewSchema = z.strictObject({
	/** FLAG_ENABLE_JOB_SOURCE_FETCH: the deployment-wide switch. Set in the environment, not on this screen. */
	fetchEnabled: z.boolean(),
	sources: z.array(
		z.strictObject({
			id: z.string(),
			label: z.string(),
			kind: z.string(),
			status: approvalStatusSchema,
			restrictions: z.array(z.string()),
			evidence: z.array(
				z.strictObject({ kind: z.string(), reference: z.string(), date: z.string(), note: z.string().nullable() }),
			),
			attribution: z.string().nullable(),
			adapter: z.enum(["none", "planned", "available"]),
			/** Whether an operator may edit this entry's terms (D-088). */
			termsEditable: z.boolean(),
			/** The newest operator edit of the terms, when there is one; the fields above already include it. */
			termsEdit: z
				.strictObject({
					editedByName: z.string(),
					editedAt: z.string(),
					note: z.string(),
					/** The terms changed after the current approval was recorded: re-read before relying on it. */
					changedSinceApproval: z.boolean(),
				})
				.nullable(),
			/** The registry's own text in code, to compare with or go back to. */
			registryTerms: z.strictObject({
				status: approvalStatusSchema,
				restrictions: z.array(z.string()),
				evidence: z.array(
					z.strictObject({ kind: z.string(), reference: z.string(), date: z.string(), note: z.string().nullable() }),
				),
				attribution: z.string().nullable(),
			}),
			termsHistory: z.array(
				z.strictObject({
					id: z.string(),
					status: z.string().nullable(),
					note: z.string(),
					editedByName: z.string(),
					editedAt: z.string(),
				}),
			),
			approvable: z.boolean(),
			needsLicence: z.boolean(),
			approval: z
				.strictObject({
					id: z.string(),
					scope: z.string(),
					licenceReference: z.string().nullable(),
					note: z.string().nullable(),
					approvedByName: z.string(),
					approvedAt: z.string(),
				})
				.nullable(),
			gate: z.enum(["allowed", "unknown-source", "not-approved", "no-adapter", "operator-off"]),
			credentials: z.array(z.strictObject({ name: z.string(), set: z.boolean() })),
			boardAdapters: z.array(z.strictObject({ id: z.string(), example: z.string().nullable() })),
			boards: z.array(
				z.strictObject({
					id: z.string(),
					adapter: z.string(),
					token: z.string(),
					label: z.string(),
					pausedAt: z.string().nullable(),
					lastStatus: z.string(),
					lastPolledAt: z.string().nullable(),
					openCount: z.number().int(),
					/** A source's Retry-After or failure back-off: no read, scheduled or manual, before this. */
					backoffUntil: z.string().nullable(),
					nextPollAt: z.string().nullable(),
					pollIntervalSeconds: z.number().int(),
					consecutiveFailures: z.number().int(),
					/** Every listing this board stored, open or closed. */
					listingCount: z.number().int(),
					/** People with a saved, hidden, applied or queued listing from this board. */
					inUse: z.number().int(),
					createdAt: z.string(),
					lastRun: z
						.strictObject({
							at: z.string(),
							outcome: z.string(),
							reason: z.string().nullable(),
							inserted: z.number().int(),
							updated: z.number().int(),
							closed: z.number().int(),
							parsed: z.number().int().nullable(),
						})
						.nullable(),
				}),
			),
		}),
	),
	history: z.array(
		z.strictObject({
			id: z.string(),
			registryId: z.string(),
			label: z.string(),
			scope: z.string(),
			licenceReference: z.string().nullable(),
			approvedByName: z.string(),
			approvedAt: z.string(),
			revokedAt: z.string().nullable(),
			revokedByName: z.string().nullable(),
		}),
	),
});
export type SourceAdminView = z.infer<typeof sourceAdminViewSchema>;

export const approveSourceInputSchema = z.strictObject({
	registryId: z.string().min(1).max(64),
	scope: z.string().trim().min(10).max(600),
	licenceReference: z.string().trim().max(300).nullable().optional(),
	note: z.string().trim().max(600).nullable().optional(),
});

export const addBoardInputSchema = z.strictObject({
	adapter: z.string().min(1).max(40),
	token: z.string().trim().min(1).max(80),
	label: z.string().trim().max(120),
});

/** What one "read now" did, as the poller reports it. */
export const readNowResultSchema = z.discriminatedUnion("status", [
	z.strictObject({ sourceId: z.string(), status: z.literal("skipped"), reason: z.string() }),
	z.strictObject({ sourceId: z.string(), status: z.literal("unchanged") }),
	z.strictObject({
		sourceId: z.string(),
		status: z.literal("quarantined"),
		reason: z.string(),
		failures: z.number().int(),
		blocked: z.boolean(),
	}),
	z.strictObject({
		sourceId: z.string(),
		status: z.enum(["ok", "partial"]),
		inserted: z.number().int(),
		closed: z.number().int(),
	}),
	z.strictObject({
		sourceId: z.string(),
		status: z.literal("error"),
		failures: z.number().int(),
		blocked: z.boolean(),
	}),
]);

export const RUN_OUTCOMES = ["ok", "partial", "unchanged", "quarantined", "error"] as const;

export const sourceRunsInputSchema = z.strictObject({
	/** One board, or every board when absent. */
	sourceId: z.string().min(1).max(64).optional(),
	outcome: z.enum(RUN_OUTCOMES).optional(),
	limit: z.number().int().min(1).max(200).default(50),
});

/** One recorded read. Never vendor text: `reason` is a short code. */
export const sourceRunSchema = z.strictObject({
	id: z.string(),
	sourceId: z.string(),
	board: z.string(),
	boardLabel: z.string(),
	registryId: z.string(),
	startedAt: z.string(),
	durationMs: z.number().int(),
	outcome: z.string(),
	reason: z.string().nullable(),
	httpStatus: z.number().int().nullable(),
	bytes: z.number().int().nullable(),
	entries: z.number().int().nullable(),
	parsed: z.number().int().nullable(),
	inserted: z.number().int(),
	updated: z.number().int(),
	closed: z.number().int(),
});

export const sourceRunsSchema = z.strictObject({
	runs: z.array(sourceRunSchema),
	/** Counts by outcome over the last 24 hours, for every board or the one asked for. */
	lastDay: z.strictObject({
		total: z.number().int(),
		ok: z.number().int(),
		partial: z.number().int(),
		unchanged: z.number().int(),
		quarantined: z.number().int(),
		error: z.number().int(),
	}),
});
export type SourceRuns = z.infer<typeof sourceRunsSchema>;

export const updateBoardInputSchema = z.strictObject({
	id: z.string().min(1).max(64),
	label: z.string().trim().min(1).max(120).optional(),
	/** Between 15 minutes and 7 days. */
	intervalMinutes: z.number().int().min(15).max(10_080).optional(),
});

export const updateTermsInputSchema = z.strictObject({
	registryId: z.string().min(1).max(64),
	status: z.enum(EDITABLE_TERMS_STATUSES),
	restrictions: z.array(z.string().trim().min(1).max(300)).max(20),
	evidence: z
		.array(
			z.strictObject({
				kind: z.enum(EVIDENCE_KINDS),
				reference: z.string().trim().min(1).max(500),
				date: z.iso.date(),
				note: z.string().trim().max(600).nullable().optional(),
			}),
		)
		.max(10),
	attribution: z.string().trim().max(200).nullable(),
	/** Why the terms changed: what was read, or who said so. */
	note: z.string().trim().min(10).max(600),
});
