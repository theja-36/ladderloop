CREATE TABLE "autopilot_send" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"item_id" text NOT NULL,
	"application_id" text,
	"to_address" text NOT NULL,
	"subject" text NOT NULL,
	"payload_hash" text NOT NULL,
	"resume_id" text,
	"message_id" text,
	"thread_id" text,
	"sent_at" timestamp with time zone NOT NULL,
	"follow_up_at" timestamp with time zone,
	"reply_at" timestamp with time zone,
	"stopped_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mail_connect_state" (
	"state" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"verifier" text NOT NULL,
	"return_to" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mail_connection" (
	"user_id" text PRIMARY KEY,
	"provider" text DEFAULT 'gmail' NOT NULL,
	"address" text NOT NULL,
	"access_token" text NOT NULL,
	"refresh_token" text,
	"expires_at" timestamp with time zone,
	"scopes" jsonb DEFAULT '[]' NOT NULL,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_sync_at" timestamp with time zone,
	"broken_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "autopilot_item" ADD COLUMN "scores" jsonb;--> statement-breakpoint
ALTER TABLE "autopilot_item" ADD COLUMN "not_sent_because" text;--> statement-breakpoint
ALTER TABLE "autopilot_settings" ADD COLUMN "template" text;--> statement-breakpoint
ALTER TABLE "autopilot_settings" ADD COLUMN "auto_send" jsonb DEFAULT '{"enabled":false,"minMatch":70,"minFormat":85,"copyToMe":true,"consentAt":null}' NOT NULL;--> statement-breakpoint
ALTER TABLE "autopilot_settings" ADD COLUMN "follow_up" jsonb DEFAULT '{"enabled":false,"afterDays":7,"consentAt":null}' NOT NULL;--> statement-breakpoint
ALTER TABLE "autopilot_settings" ADD COLUMN "linkedin_weekly" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "autopilot_settings" ADD COLUMN "last_linkedin_notice_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "autopilot_send_item_id_index" ON "autopilot_send" ("item_id");--> statement-breakpoint
CREATE INDEX "autopilot_send_user_id_sent_at_index" ON "autopilot_send" ("user_id","sent_at");--> statement-breakpoint
CREATE INDEX "autopilot_send_application_id_index" ON "autopilot_send" ("application_id");--> statement-breakpoint
CREATE INDEX "mail_connect_state_user_id_index" ON "mail_connect_state" ("user_id");--> statement-breakpoint
ALTER TABLE "autopilot_send" ADD CONSTRAINT "autopilot_send_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "autopilot_send" ADD CONSTRAINT "autopilot_send_item_id_autopilot_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "autopilot_item"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "autopilot_send" ADD CONSTRAINT "autopilot_send_application_id_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "mail_connect_state" ADD CONSTRAINT "mail_connect_state_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mail_connection" ADD CONSTRAINT "mail_connection_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;