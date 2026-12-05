CREATE TABLE "operator_role_change" (
	"id" text PRIMARY KEY,
	"action" text NOT NULL,
	"target_id" text,
	"target_name" text NOT NULL,
	"changed_by" text,
	"changed_by_name" text NOT NULL,
	"reason" text NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "operator_role_change_changed_at_index" ON "operator_role_change" ("changed_at");--> statement-breakpoint
CREATE INDEX "operator_role_change_target_id_index" ON "operator_role_change" ("target_id");--> statement-breakpoint
CREATE INDEX "operator_role_change_changed_by_index" ON "operator_role_change" ("changed_by");--> statement-breakpoint
ALTER TABLE "operator_role_change" ADD CONSTRAINT "operator_role_change_target_id_user_id_fkey" FOREIGN KEY ("target_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "operator_role_change" ADD CONSTRAINT "operator_role_change_changed_by_user_id_fkey" FOREIGN KEY ("changed_by") REFERENCES "user"("id") ON DELETE SET NULL;