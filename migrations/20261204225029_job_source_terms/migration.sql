CREATE TABLE "job_source_terms" (
	"id" text PRIMARY KEY,
	"registry_id" text NOT NULL,
	"status" text,
	"restrictions" jsonb,
	"evidence" jsonb,
	"attribution" text,
	"note" text NOT NULL,
	"edited_by" text,
	"edited_by_name" text NOT NULL,
	"edited_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "job_source_terms_registry_id_edited_at_index" ON "job_source_terms" ("registry_id","edited_at");--> statement-breakpoint
CREATE INDEX "job_source_terms_edited_by_index" ON "job_source_terms" ("edited_by");--> statement-breakpoint
ALTER TABLE "job_source_terms" ADD CONSTRAINT "job_source_terms_edited_by_user_id_fkey" FOREIGN KEY ("edited_by") REFERENCES "user"("id") ON DELETE SET NULL;