ALTER TABLE "application" ADD COLUMN "opportunity_kind" text DEFAULT 'job' NOT NULL;--> statement-breakpoint
ALTER TABLE "application" ADD COLUMN "target_country" text;--> statement-breakpoint
ALTER TABLE "application" ADD COLUMN "work_arrangement" text;--> statement-breakpoint
ALTER TABLE "application" ADD COLUMN "employment_type" text;--> statement-breakpoint
ALTER TABLE "application" ADD COLUMN "deadline" date;--> statement-breakpoint
ALTER TABLE "application" ADD COLUMN "salary_detail" jsonb;--> statement-breakpoint
ALTER TABLE "application" ADD COLUMN "intake" jsonb;--> statement-breakpoint
CREATE INDEX "application_user_id_opportunity_kind_index" ON "application" ("user_id","opportunity_kind");