/**
 * The account export's share of the product-v3 and later records (including autopilot, saved searches and alerts). Secrets don't exist among them; hashes are left out because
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
	autopilotSettings: z
		.array(
			createSelectSchema(schema.autopilotSettings, {
				kinds: z.array(z.string()),
				countries: z.array(z.string()),
				quietHours: z.unknown(),
				excludedEmployers: z.array(z.unknown()),
				autoSend: z.unknown(),
				followUp: z.unknown(),
			}).omit({ userId: true }),
		)
		.optional(),
	autopilotItems: z
		.array(
			createSelectSchema(schema.autopilotItem, {
				why: z.unknown(),
				proposals: z.array(z.unknown()),
				questions: z.array(z.unknown()),
				scores: z.unknown(),
			}).omit({ userId: true }),
		)
		.optional(),
	savedSearches: z
		.array(createSelectSchema(schema.savedSearch, { query: z.unknown() }).omit({ userId: true }))
		.optional(),
	listingStates: z.array(createSelectSchema(schema.jobListingState).omit({ userId: true })).optional(),
	listingAlerts: z.array(createSelectSchema(schema.listingAlert).omit({ userId: true })).optional(),
	autopilotSends: z
		.array(createSelectSchema(schema.autopilotSend).omit({ userId: true, payloadHash: true }))
		.optional(),
	/** Devices with notifications on: kind, label and dates only, never the push token or endpoint. */
	pushDevices: z
		.array(
			createSelectSchema(schema.pushSubscription).pick({ kind: true, label: true, createdAt: true, lastSentAt: true }),
		)
		.optional(),
	/** The connected mailbox's address and dates only; its tokens never leave the server. */
	mailConnections: z
		.array(createSelectSchema(schema.mailConnection).pick({ address: true, provider: true, connectedAt: true }))
		.optional(),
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
		autopilotSettings,
		autopilotItems,
		savedSearches,
		listingStates,
		listingAlerts,
		autopilotSends,
		mailConnections,
		pushDevices,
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
		db.select().from(schema.autopilotSettings).where(eq(schema.autopilotSettings.userId, userId)),
		db.select().from(schema.autopilotItem).where(eq(schema.autopilotItem.userId, userId)),
		db.select().from(schema.savedSearch).where(eq(schema.savedSearch.userId, userId)),
		db.select().from(schema.jobListingState).where(eq(schema.jobListingState.userId, userId)),
		db.select().from(schema.listingAlert).where(eq(schema.listingAlert.userId, userId)),
		db.select().from(schema.autopilotSend).where(eq(schema.autopilotSend.userId, userId)),
		db
			.select({
				address: schema.mailConnection.address,
				provider: schema.mailConnection.provider,
				connectedAt: schema.mailConnection.connectedAt,
			})
			.from(schema.mailConnection)
			.where(eq(schema.mailConnection.userId, userId)),
		db
			.select({
				kind: schema.pushSubscription.kind,
				label: schema.pushSubscription.label,
				createdAt: schema.pushSubscription.createdAt,
				lastSentAt: schema.pushSubscription.lastSentAt,
			})
			.from(schema.pushSubscription)
			.where(eq(schema.pushSubscription.userId, userId)),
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
		autopilotSettings: autopilotSettings.map(({ userId: _owner, ...row }) => row),
		autopilotItems: autopilotItems.map(({ userId: _owner, ...row }) => row),
		savedSearches: savedSearches.map(({ userId: _owner, ...row }) => row),
		listingStates: listingStates.map(({ userId: _owner, ...row }) => row),
		listingAlerts: listingAlerts.map(({ userId: _owner, ...row }) => row),
		autopilotSends: autopilotSends.map(({ userId: _owner, payloadHash: _hash, ...row }) => row),
		mailConnections,
		pushDevices,
		...(await exportTeamData(userId)),
	};
}
