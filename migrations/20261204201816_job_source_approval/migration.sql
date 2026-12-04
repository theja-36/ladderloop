CREATE TABLE "job_source_approval" (
	"id" text PRIMARY KEY,
	"registry_id" text NOT NULL,
	"scope" text NOT NULL,
	"licence_reference" text,
	"note" text,
	"approved_by" text,
	"approved_by_name" text NOT NULL,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" text
);
--> statement-breakpoint
CREATE INDEX "job_source_approval_registry_id_approved_at_index" ON "job_source_approval" ("registry_id","approved_at");--> statement-breakpoint
CREATE UNIQUE INDEX "job_source_approval_active_unique" ON "job_source_approval" ("registry_id") WHERE "revoked_at" is null;--> statement-breakpoint
ALTER TABLE "job_source_approval" ADD CONSTRAINT "job_source_approval_approved_by_user_id_fkey" FOREIGN KEY ("approved_by") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "job_source_approval" ADD CONSTRAINT "job_source_approval_revoked_by_user_id_fkey" FOREIGN KEY ("revoked_by") REFERENCES "user"("id") ON DELETE SET NULL;