CREATE TABLE "listing_email_delivery" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"transport" text,
	"listing_count" integer NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"attempted_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"reason" text,
	"message" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listing_email_preference" (
	"user_id" text PRIMARY KEY,
	"enabled" boolean DEFAULT false NOT NULL,
	"enabled_at" timestamp with time zone,
	"disabled_at" timestamp with time zone,
	"disabled_reason" text
);
--> statement-breakpoint
CREATE UNIQUE INDEX "listing_email_delivery_user_id_key_index" ON "listing_email_delivery" ("user_id","key");--> statement-breakpoint
CREATE INDEX "listing_email_delivery_status_attempted_at_index" ON "listing_email_delivery" ("status","attempted_at");--> statement-breakpoint
ALTER TABLE "listing_email_delivery" ADD CONSTRAINT "listing_email_delivery_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "listing_email_preference" ADD CONSTRAINT "listing_email_preference_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;