import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { eq, exists, sql } from "drizzle-orm";
import { db } from "@reactive-resume/db/client";
import * as schema from "@reactive-resume/db/schema";

/**
 * A document an application was sent with is kept until that application is deleted (docs/decisions.md D-007).
 *
 * When an application reaches Applied, the linked resume and letter are saved as "sent" versions and the application
 * points at them, so it can always show exactly what went out. Those versions cascade from their document, so deleting
 * the document for good would erase the record. Every permanent delete (Delete now, Delete forever, Empty Trash and
 * the 30-day Trash expiry) leaves such a document in place. Deleting the account still removes everything.
 */
export const DOCUMENT_SENT_MESSAGE =
	"This document was sent with a job application, so it's kept as the record of what you sent. Delete that application for good (including from Trash) first to delete the document for good.";

/** True for the resume in `resumeId` while an application still points at one of its sent versions. */
export const resumeSentWithApplication = (resumeId: AnyPgColumn) =>
	exists(
		db
			.select({ one: sql`1` })
			.from(schema.application)
			.innerJoin(schema.resumeVersion, eq(schema.application.sentResumeVersionId, schema.resumeVersion.id))
			.where(eq(schema.resumeVersion.resumeId, resumeId)),
	);

/** True for the letter in `coverLetterId` while an application still points at one of its sent versions. */
export const letterSentWithApplication = (coverLetterId: AnyPgColumn) =>
	exists(
		db
			.select({ one: sql`1` })
			.from(schema.application)
			.innerJoin(
				schema.coverLetterVersion,
				eq(schema.application.sentCoverLetterVersionId, schema.coverLetterVersion.id),
			)
			.where(eq(schema.coverLetterVersion.coverLetterId, coverLetterId)),
	);
