import type { StoredApproval, TermsRevision } from "@reactive-resume/schema/job-sources";
import { desc, isNull } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as tables from "@reactive-resume/db/schema";

/** The active approval per registry entry, for the fetch gate. One query; callers read it once per tick or view. */
export async function activeApprovals(): Promise<Map<string, StoredApproval>> {
	const rows = await db
		.select({
			registryId: tables.jobSourceApproval.registryId,
			scope: tables.jobSourceApproval.scope,
			licenceReference: tables.jobSourceApproval.licenceReference,
		})
		.from(tables.jobSourceApproval)
		.where(isNull(tables.jobSourceApproval.revokedAt));
	return new Map(rows.map((row) => [row.registryId, row]));
}

/** The newest terms edit per registry entry (D-088), for the gate, approvals and credit lines. One query. */
export async function activeTerms(): Promise<Map<string, TermsRevision>> {
	const rows = await db
		.select({
			registryId: tables.jobSourceTerms.registryId,
			status: tables.jobSourceTerms.status,
			restrictions: tables.jobSourceTerms.restrictions,
			evidence: tables.jobSourceTerms.evidence,
			attribution: tables.jobSourceTerms.attribution,
		})
		.from(tables.jobSourceTerms)
		.orderBy(desc(tables.jobSourceTerms.editedAt), desc(tables.jobSourceTerms.id));
	const newest = new Map<string, TermsRevision>();
	for (const row of rows) if (!newest.has(row.registryId)) newest.set(row.registryId, row);
	return newest;
}
