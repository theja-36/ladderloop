CREATE TABLE "autopilot_item" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"listing_id" text NOT NULL,
	"application_id" text,
	"state" text NOT NULL,
	"engine" text DEFAULT 'local' NOT NULL,
	"why" jsonb NOT NULL,
	"proposals" jsonb DEFAULT '[]' NOT NULL,
	"questions" jsonb DEFAULT '[]' NOT NULL,
	"note" text,
	"dismiss_reason" text,
	"dismissed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "autopilot_settings" (
	"user_id" text PRIMARY KEY,
	"enabled" boolean DEFAULT false NOT NULL,
	"enabled_at" timestamp with time zone,
	"paused_at" timestamp with time zone,
	"max_per_day" integer DEFAULT 10 NOT NULL,
	"min_strength" text DEFAULT 'good' NOT NULL,
	"kinds" jsonb DEFAULT '["full-time","part-time","internship","contract"]' NOT NULL,
	"countries" jsonb DEFAULT '[]' NOT NULL,
	"only_sponsor_register" boolean DEFAULT false NOT NULL,
	"quiet_hours" jsonb DEFAULT '{"enabled":false,"start":"22:00","end":"07:00","timezone":"UTC"}' NOT NULL,
	"excluded_employers" jsonb DEFAULT '[]' NOT NULL,
	"last_run_at" timestamp with time zone,
	"last_manual_run_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listing_alert" (
	"user_id" text,
	"listing_id" text,
	"search_id" text,
	"batch_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_alert_pkey" PRIMARY KEY("user_id","listing_id")
);
--> statement-breakpoint
ALTER TABLE "saved_search" ADD COLUMN "instant_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sponsor_register_entry" ADD COLUMN "organisation_token_key" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "sponsor_register_entry" ADD COLUMN "organisation_compact_key" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "sponsor_register_entry" ADD COLUMN "town" text;--> statement-breakpoint
ALTER TABLE "sponsor_register_entry" ADD COLUMN "county" text;--> statement-breakpoint
ALTER TABLE "sponsor_register_entry" ADD COLUMN "licence_type" text;--> statement-breakpoint
ALTER TABLE "sponsor_register_entry" ADD COLUMN "import_batch_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "autopilot_item_user_id_listing_id_index" ON "autopilot_item" ("user_id","listing_id");--> statement-breakpoint
CREATE INDEX "autopilot_item_user_id_state_created_at_index" ON "autopilot_item" ("user_id","state","created_at");--> statement-breakpoint
CREATE INDEX "autopilot_item_application_id_index" ON "autopilot_item" ("application_id");--> statement-breakpoint
CREATE INDEX "autopilot_item_listing_id_index" ON "autopilot_item" ("listing_id");--> statement-breakpoint
CREATE INDEX "listing_alert_listing_id_index" ON "listing_alert" ("listing_id");--> statement-breakpoint
CREATE INDEX "listing_alert_user_id_created_at_index" ON "listing_alert" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "sponsor_register_entry_market_organisation_token_key_index" ON "sponsor_register_entry" ("market","organisation_token_key");--> statement-breakpoint
CREATE INDEX "sponsor_register_entry_market_organisation_compact_key_index" ON "sponsor_register_entry" ("market","organisation_compact_key");--> statement-breakpoint
CREATE INDEX "sponsor_register_entry_import_batch_id_index" ON "sponsor_register_entry" ("import_batch_id");--> statement-breakpoint
ALTER TABLE "autopilot_item" ADD CONSTRAINT "autopilot_item_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "autopilot_item" ADD CONSTRAINT "autopilot_item_listing_id_job_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "job_listing"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "autopilot_item" ADD CONSTRAINT "autopilot_item_application_id_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "autopilot_settings" ADD CONSTRAINT "autopilot_settings_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "listing_alert" ADD CONSTRAINT "listing_alert_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "listing_alert" ADD CONSTRAINT "listing_alert_listing_id_job_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "job_listing"("id") ON DELETE CASCADE;