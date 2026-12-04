import z from "zod";
import { approvalStatusSchema } from "./job-sources";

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
