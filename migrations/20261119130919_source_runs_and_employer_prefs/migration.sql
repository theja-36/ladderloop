CREATE TABLE "employer_preference" (
	"user_id" text,
	"employer_norm" text,
	"label" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employer_preference_pkey" PRIMARY KEY("user_id","employer_norm")
);
--> statement-breakpoint
CREATE TABLE "job_source_run" (
	"id" text PRIMARY KEY,
	"source_id" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"outcome" text NOT NULL,
	"reason" text,
	"http_status" integer,
	"bytes" integer,
	"entries" integer,
	"parsed" integer,
	"inserted" integer DEFAULT 0 NOT NULL,
	"updated" integer DEFAULT 0 NOT NULL,
	"closed" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_listing_state" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "job_source" ADD COLUMN "etag" text;--> statement-breakpoint
ALTER TABLE "job_source" ADD COLUMN "last_modified" text;--> statement-breakpoint
CREATE INDEX "job_source_run_source_id_started_at_index" ON "job_source_run" ("source_id","started_at");--> statement-breakpoint
ALTER TABLE "employer_preference" ADD CONSTRAINT "employer_preference_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "job_source_run" ADD CONSTRAINT "job_source_run_source_id_job_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "job_source"("id") ON DELETE CASCADE;