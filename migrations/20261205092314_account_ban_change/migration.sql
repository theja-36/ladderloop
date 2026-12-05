CREATE TABLE "account_ban_change" (
	"id" text PRIMARY KEY,
	"action" text NOT NULL,
	"target_id" text,
	"target_name" text NOT NULL,
	"changed_by" text,
	"changed_by_name" text NOT NULL,
	"reason" text NOT NULL,
	"expires_at" timestamp with time zone,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "account_ban_change_changed_at_index" ON "account_ban_change" ("changed_at");--> statement-breakpoint
CREATE INDEX "account_ban_change_target_id_index" ON "account_ban_change" ("target_id");--> statement-breakpoint
CREATE INDEX "account_ban_change_changed_by_index" ON "account_ban_change" ("changed_by");--> statement-breakpoint
ALTER TABLE "account_ban_change" ADD CONSTRAINT "account_ban_change_target_id_user_id_fkey" FOREIGN KEY ("target_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "account_ban_change" ADD CONSTRAINT "account_ban_change_changed_by_user_id_fkey" FOREIGN KEY ("changed_by") REFERENCES "user"("id") ON DELETE SET NULL;