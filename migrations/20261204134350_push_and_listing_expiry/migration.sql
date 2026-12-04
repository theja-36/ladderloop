CREATE TABLE "push_subscription" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"target" text NOT NULL,
	"p256dh" text,
	"auth" text,
	"label" text DEFAULT '' NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"last_sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_listing" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "job_listing_status_expires_at_index" ON "job_listing" ("status","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscription_user_id_target_index" ON "push_subscription" ("user_id","target");--> statement-breakpoint
CREATE INDEX "push_subscription_target_index" ON "push_subscription" ("target");--> statement-breakpoint
ALTER TABLE "push_subscription" ADD CONSTRAINT "push_subscription_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;