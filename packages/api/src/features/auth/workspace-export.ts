/**
 * The account export's share of the product-v3 records. Secrets don't exist among them; hashes are left out because
 * they mean nothing outside this server.
 */
import { eq } from "drizzle-orm";
import { createSelectSchema } from "drizzle-zod";
import z from "zod";
import { db } from "@reactive-resume/db/client";
import * as schema from "@reactive-resume/db/schema";
import { assistantActivitySchema, assistantPolicySchema } from "@reactive-resume/schema/assistant-access";
import { exportTeamData, teamExportShape } from "../teams/export";

export const workspaceExportShape = {
	employerNotes: z.array(createSelectSchema(schema.employerNote).omit({ userId: true })).optional(),
	statusSignals: z.array(createSelectSchema(schema.statusSignal).omit({ userId: true })).optional(),
	outreachContacts: z.array(createSelectSchema(schema.outreachContact).omit({ userId: true })).optional(),
	outreachDrafts: z
		.array(createSelectSchema(schema.outreachDraft).omit({ userId: true, approvedHash: true }))
		.optional(),
	outreachSuppressions: z.array(createSelectSchema(schema.outreachSuppression).pick({ createdAt: true })).optional(),
	portfolios: z
		.array(createSelectSchema(schema.portfolio, { sections: z.array(z.unknown()) }).omit({ userId: true }))
		.optional(),
	evidenceRepositories: z
		.array(
			createSelectSchema(schema.evidenceRepository, {
				languages: z.array(z.string()),
				topics: z.array(z.string()),
			}).omit({ userId: true }),
		)
		.optional(),
	skillResources: z.array(createSelectSchema(schema.skillResource).omit({ userId: true })).optional(),
	applyQueueItems: z
		.array(
			createSelectSchema(schema.applyQueueItem, { selection: z.unknown() }).omit({ userId: true, fingerprint: true }),
		)
		.optional(),
	applyQueueEvents: z.array(createSelectSchema(schema.applyQueueEvent).omit({ userId: true })).optional(),
	assistantPolicies: z.array(z.object({ policy: assistantPolicySchema, updatedAt: z.date() })).optional(),
	assistantActivity: z.array(assistantActivitySchema).optional(),
	...teamExportShape,
};

export async function exportWorkspaceData(userId: string) {
	const [
		employerNotes,
		statusSignals,
		contacts,
		drafts,
		suppressions,
		portfolios,
		repositories,
		resources,
		queued,
		log,
		policies,
		calls,
	] = await Promise.all([
		db.select().from(schema.employerNote).where(eq(schema.employerNote.userId, userId)),
		db.select().from(schema.statusSignal).where(eq(schema.statusSignal.userId, userId)),
		db.select().from(schema.outreachContact).where(eq(schema.outreachContact.userId, userId)),
		db.select().from(schema.outreachDraft).where(eq(schema.outreachDraft.userId, userId)),
		db.select().from(schema.outreachSuppression).where(eq(schema.outreachSuppression.userId, userId)),
		db.select().from(schema.portfolio).where(eq(schema.portfolio.userId, userId)),
		db.select().from(schema.evidenceRepository).where(eq(schema.evidenceRepository.userId, userId)),
		db.select().from(schema.skillResource).where(eq(schema.skillResource.userId, userId)),
		db.select().from(schema.applyQueueItem).where(eq(schema.applyQueueItem.userId, userId)),
		db.select().from(schema.applyQueueEvent).where(eq(schema.applyQueueEvent.userId, userId)),
		db.select().from(schema.assistantPolicy).where(eq(schema.assistantPolicy.userId, userId)),
		db.select().from(schema.assistantActivity).where(eq(schema.assistantActivity.userId, userId)),
	]);
	// The output schema drops owner ids and hashes; they are removed here too, so no caller can pass them on.
	return {
		employerNotes: employerNotes.map(({ userId: _owner, ...row }) => row),
		statusSignals: statusSignals.map(({ userId: _owner, ...row }) => row),
		outreachContacts: contacts.map(({ userId: _owner, ...row }) => row),
		outreachDrafts: drafts.map(({ userId: _owner, approvedHash: _hash, ...row }) => row),
		outreachSuppressions: suppressions.map((row) => ({ createdAt: row.createdAt })),
		portfolios: portfolios.map(({ userId: _owner, ...row }) => row),
		evidenceRepositories: repositories.map(({ userId: _owner, ...row }) => row),
		skillResources: resources.map(({ userId: _owner, ...row }) => row),
		applyQueueItems: queued.map(({ userId: _owner, fingerprint: _hash, ...row }) => row),
		applyQueueEvents: log.map(({ userId: _owner, ...row }) => row),
		assistantPolicies: policies.map(({ userId: _owner, ...row }) => row),
		assistantActivity: calls.map(({ userId: _owner, ...row }) => row),
		...(await exportTeamData(userId)),
	};
}
