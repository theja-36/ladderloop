import type { StoredApproval } from "@reactive-resume/schema/job-sources";
import { isNull } from "drizzle-orm";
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
