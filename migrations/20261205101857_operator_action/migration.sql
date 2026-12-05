CREATE TABLE "operator_action" (
	"id" text PRIMARY KEY,
	"kind" text NOT NULL,
	"subject" text NOT NULL,
	"detail" text,
	"actor_id" text,
	"actor_name" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "operator_action_at_index" ON "operator_action" ("at");--> statement-breakpoint
CREATE INDEX "operator_action_actor_id_index" ON "operator_action" ("actor_id");--> statement-breakpoint
ALTER TABLE "operator_action" ADD CONSTRAINT "operator_action_actor_id_user_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user"("id") ON DELETE SET NULL;