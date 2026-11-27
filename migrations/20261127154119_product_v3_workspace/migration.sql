CREATE TABLE "employer_note" (
	"user_id" text,
	"employer_norm" text,
	"label" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"is_startup" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employer_note_pkey" PRIMARY KEY("user_id","employer_norm")
);
--> statement-breakpoint
CREATE TABLE "evidence_repository" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"url" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"languages" jsonb DEFAULT '[]' NOT NULL,
	"topics" jsonb DEFAULT '[]' NOT NULL,
	"readme" text DEFAULT '' NOT NULL,
	"source" text DEFAULT 'typed' NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outreach_approval" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outreach_contact" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"company" text NOT NULL,
	"email" text NOT NULL,
	"email_source" text NOT NULL,
	"confirmed_at" timestamp with time zone NOT NULL,
	"replied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outreach_draft" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"contact_id" text NOT NULL,
	"application_id" text,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"approved_at" timestamp with time zone,
	"approved_hash" text,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outreach_suppression" (
	"user_id" text,
	"email_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outreach_suppression_pkey" PRIMARY KEY("user_id","email_hash")
);
--> statement-breakpoint
CREATE TABLE "portfolio" (
	"user_id" text PRIMARY KEY,
	"title" text NOT NULL,
	"headline" text DEFAULT '' NOT NULL,
	"about" text DEFAULT '' NOT NULL,
	"template" text DEFAULT 'plain' NOT NULL,
	"sections" jsonb DEFAULT '[]' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skill_resource" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"skill" text NOT NULL,
	"url" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "status_signal" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"application_id" text,
	"suggested_status" text NOT NULL,
	"evidence" text NOT NULL,
	"sender_domain" text,
	"subject" text,
	"state" text DEFAULT 'pending' NOT NULL,
	"applied_status" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "evidence_repository_user_id_url_index" ON "evidence_repository" ("user_id","url");--> statement-breakpoint
CREATE INDEX "outreach_approval_user_id_created_at_index" ON "outreach_approval" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "outreach_contact_user_id_index" ON "outreach_contact" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "outreach_contact_user_id_email_index" ON "outreach_contact" ("user_id","email");--> statement-breakpoint
CREATE INDEX "outreach_draft_user_id_contact_id_index" ON "outreach_draft" ("user_id","contact_id");--> statement-breakpoint
CREATE INDEX "outreach_draft_contact_id_index" ON "outreach_draft" ("contact_id");--> statement-breakpoint
CREATE INDEX "outreach_draft_application_id_index" ON "outreach_draft" ("application_id");--> statement-breakpoint
CREATE UNIQUE INDEX "skill_resource_user_id_skill_url_index" ON "skill_resource" ("user_id","skill","url");--> statement-breakpoint
CREATE INDEX "status_signal_user_id_state_created_at_index" ON "status_signal" ("user_id","state","created_at");--> statement-breakpoint
CREATE INDEX "status_signal_application_id_index" ON "status_signal" ("application_id");--> statement-breakpoint
ALTER TABLE "employer_note" ADD CONSTRAINT "employer_note_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "evidence_repository" ADD CONSTRAINT "evidence_repository_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "outreach_approval" ADD CONSTRAINT "outreach_approval_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "outreach_contact" ADD CONSTRAINT "outreach_contact_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "outreach_draft" ADD CONSTRAINT "outreach_draft_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "outreach_draft" ADD CONSTRAINT "outreach_draft_contact_id_outreach_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "outreach_contact"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "outreach_draft" ADD CONSTRAINT "outreach_draft_application_id_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "outreach_suppression" ADD CONSTRAINT "outreach_suppression_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "portfolio" ADD CONSTRAINT "portfolio_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "skill_resource" ADD CONSTRAINT "skill_resource_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "status_signal" ADD CONSTRAINT "status_signal_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "status_signal" ADD CONSTRAINT "status_signal_application_id_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE SET NULL;