CREATE TABLE "discover_visit" (
	"user_id" text PRIMARY KEY,
	"last_visit_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_listing" (
	"id" text PRIMARY KEY,
	"source_id" text NOT NULL,
	"external_id" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"title" text NOT NULL,
	"company" text NOT NULL,
	"kind" text DEFAULT 'job' NOT NULL,
	"country" text,
	"city" text,
	"locations" jsonb DEFAULT '[]' NOT NULL,
	"arrangement" text,
	"employment_type" text,
	"team" text,
	"description" text DEFAULT '' NOT NULL,
	"skills" jsonb DEFAULT '[]' NOT NULL,
	"salary" jsonb,
	"posted_at" timestamp with time zone,
	"deadline" date,
	"internship" jsonb,
	"listing_url" text NOT NULL,
	"apply_url" text,
	"sponsorship" jsonb DEFAULT '[]' NOT NULL,
	"applicant_count" jsonb,
	"status" text DEFAULT 'open' NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"content_hash" text NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"missing_polls" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_listing_state" (
	"user_id" text,
	"listing_id" text,
	"state" text NOT NULL,
	"application_id" text,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_listing_state_pkey" PRIMARY KEY("user_id","listing_id")
);
--> statement-breakpoint
CREATE TABLE "job_source" (
	"id" text PRIMARY KEY,
	"adapter" text NOT NULL,
	"board_token" text,
	"label" text NOT NULL,
	"registry_id" text NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"poll_interval_seconds" integer DEFAULT 21600 NOT NULL,
	"next_poll_at" timestamp with time zone,
	"lease_until" timestamp with time zone,
	"last_polled_at" timestamp with time zone,
	"last_status" text DEFAULT 'never' NOT NULL,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"backoff_until" timestamp with time zone,
	"paused_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_search" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"query" jsonb NOT NULL,
	"notify" text DEFAULT 'off' NOT NULL,
	"paused_at" timestamp with time zone,
	"last_run_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sponsor_register_entry" (
	"id" text PRIMARY KEY,
	"market" text NOT NULL,
	"register_name" text NOT NULL,
	"organisation" text NOT NULL,
	"organisation_norm" text NOT NULL,
	"route" text,
	"rating" text,
	"source_url" text NOT NULL,
	"register_date" date,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "job_listing_source_id_external_id_index" ON "job_listing" ("source_id","external_id");--> statement-breakpoint
CREATE INDEX "job_listing_status_is_sample_first_seen_at_index" ON "job_listing" ("status","is_sample","first_seen_at");--> statement-breakpoint
CREATE INDEX "job_listing_dedupe_key_index" ON "job_listing" ("dedupe_key");--> statement-breakpoint
CREATE INDEX "job_listing_country_index" ON "job_listing" ("country");--> statement-breakpoint
CREATE INDEX "job_listing_state_listing_id_index" ON "job_listing_state" ("listing_id");--> statement-breakpoint
CREATE INDEX "job_listing_state_application_id_index" ON "job_listing_state" ("application_id");--> statement-breakpoint
CREATE UNIQUE INDEX "job_source_adapter_board_token_index" ON "job_source" ("adapter","board_token");--> statement-breakpoint
CREATE INDEX "job_source_next_poll_at_index" ON "job_source" ("next_poll_at");--> statement-breakpoint
CREATE INDEX "saved_search_user_id_index" ON "saved_search" ("user_id");--> statement-breakpoint
CREATE INDEX "sponsor_register_entry_market_organisation_norm_index" ON "sponsor_register_entry" ("market","organisation_norm");--> statement-breakpoint
ALTER TABLE "discover_visit" ADD CONSTRAINT "discover_visit_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "job_listing" ADD CONSTRAINT "job_listing_source_id_job_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "job_source"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "job_listing_state" ADD CONSTRAINT "job_listing_state_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "job_listing_state" ADD CONSTRAINT "job_listing_state_listing_id_job_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "job_listing"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "job_listing_state" ADD CONSTRAINT "job_listing_state_application_id_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "saved_search" ADD CONSTRAINT "saved_search_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;