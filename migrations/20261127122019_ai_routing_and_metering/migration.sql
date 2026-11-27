CREATE TABLE "ai_preference" (
	"user_id" text PRIMARY KEY,
	"privacy_mode" text DEFAULT 'standard' NOT NULL,
	"monthly_cap_micros" bigint,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_request" ADD COLUMN "is_local" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_request" ADD COLUMN "input_tokens" integer;--> statement-breakpoint
ALTER TABLE "ai_request" ADD COLUMN "output_tokens" integer;--> statement-breakpoint
ALTER TABLE "ai_request" ADD COLUMN "cost_micros" bigint;--> statement-breakpoint
ALTER TABLE "ai_preference" ADD CONSTRAINT "ai_preference_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;