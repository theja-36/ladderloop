CREATE TABLE "apply_queue_event" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"application_id" text,
	"action" text NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apply_queue_item" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"application_id" text NOT NULL,
	"selection" jsonb,
	"fingerprint" text,
	"approved_at" timestamp with time zone,
	"taken_at" timestamp with time zone,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apply_queue_state" (
	"user_id" text PRIMARY KEY,
	"paused_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "apply_queue_event_user_id_created_at_index" ON "apply_queue_event" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "apply_queue_item_user_id_created_at_index" ON "apply_queue_item" ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "apply_queue_item_one_active" ON "apply_queue_item" ("user_id","application_id") WHERE removed_at is null;--> statement-breakpoint
ALTER TABLE "apply_queue_event" ADD CONSTRAINT "apply_queue_event_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "apply_queue_event" ADD CONSTRAINT "apply_queue_event_application_id_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "apply_queue_item" ADD CONSTRAINT "apply_queue_item_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "apply_queue_item" ADD CONSTRAINT "apply_queue_item_application_id_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "apply_queue_state" ADD CONSTRAINT "apply_queue_state_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;