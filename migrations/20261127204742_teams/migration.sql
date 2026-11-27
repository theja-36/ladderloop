CREATE TABLE "team" (
	"id" text PRIMARY KEY,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"sharing_enabled" boolean DEFAULT true NOT NULL,
	"require_approval" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_event" (
	"id" text PRIMARY KEY,
	"team_id" text NOT NULL,
	"user_id" text,
	"action" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_invite" (
	"id" text PRIMARY KEY,
	"team_id" text NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"token_hash" text NOT NULL UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "team_member" (
	"team_id" text,
	"user_id" text,
	"role" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_member_pkey" PRIMARY KEY("team_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "team_resource" (
	"id" text PRIMARY KEY,
	"team_id" text NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"url" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_review" (
	"id" text PRIMARY KEY,
	"team_id" text NOT NULL,
	"requester_id" text NOT NULL,
	"reviewer_id" text,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"lines" jsonb NOT NULL,
	"question" text DEFAULT '' NOT NULL,
	"state" text NOT NULL,
	"due_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delivered_at" timestamp with time zone,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "team_review_comment" (
	"id" text PRIMARY KEY,
	"review_id" text NOT NULL,
	"user_id" text NOT NULL,
	"line_key" text,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_shared_application" (
	"team_id" text,
	"user_id" text NOT NULL,
	"application_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_shared_application_pkey" PRIMARY KEY("team_id","application_id")
);
--> statement-breakpoint
CREATE INDEX "team_owner_id_index" ON "team" ("owner_id");--> statement-breakpoint
CREATE INDEX "team_event_team_id_created_at_index" ON "team_event" ("team_id","created_at");--> statement-breakpoint
CREATE INDEX "team_invite_team_id_created_at_index" ON "team_invite" ("team_id","created_at");--> statement-breakpoint
CREATE INDEX "team_member_user_id_index" ON "team_member" ("user_id");--> statement-breakpoint
CREATE INDEX "team_resource_team_id_index" ON "team_resource" ("team_id");--> statement-breakpoint
CREATE INDEX "team_resource_user_id_index" ON "team_resource" ("user_id");--> statement-breakpoint
CREATE INDEX "team_review_team_id_created_at_index" ON "team_review" ("team_id","created_at");--> statement-breakpoint
CREATE INDEX "team_review_requester_id_index" ON "team_review" ("requester_id");--> statement-breakpoint
CREATE INDEX "team_review_reviewer_id_index" ON "team_review" ("reviewer_id");--> statement-breakpoint
CREATE INDEX "team_review_comment_review_id_created_at_index" ON "team_review_comment" ("review_id","created_at");--> statement-breakpoint
CREATE INDEX "team_review_comment_user_id_index" ON "team_review_comment" ("user_id");--> statement-breakpoint
CREATE INDEX "team_shared_application_user_id_index" ON "team_shared_application" ("user_id");--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_owner_id_user_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_event" ADD CONSTRAINT "team_event_team_id_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_event" ADD CONSTRAINT "team_event_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "team_invite" ADD CONSTRAINT "team_invite_team_id_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_member" ADD CONSTRAINT "team_member_team_id_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_member" ADD CONSTRAINT "team_member_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_resource" ADD CONSTRAINT "team_resource_team_id_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_resource" ADD CONSTRAINT "team_resource_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_review" ADD CONSTRAINT "team_review_team_id_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_review" ADD CONSTRAINT "team_review_requester_id_user_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_review" ADD CONSTRAINT "team_review_reviewer_id_user_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "team_review_comment" ADD CONSTRAINT "team_review_comment_review_id_team_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "team_review"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_review_comment" ADD CONSTRAINT "team_review_comment_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_shared_application" ADD CONSTRAINT "team_shared_application_team_id_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_shared_application" ADD CONSTRAINT "team_shared_application_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_shared_application" ADD CONSTRAINT "team_shared_application_application_id_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE CASCADE;