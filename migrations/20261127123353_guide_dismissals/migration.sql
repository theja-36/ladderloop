CREATE TABLE "guide_dismissal" (
	"user_id" text,
	"scope" text,
	"rule" text,
	"detail_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guide_dismissal_pkey" PRIMARY KEY("user_id","scope","rule")
);
--> statement-breakpoint
ALTER TABLE "guide_dismissal" ADD CONSTRAINT "guide_dismissal_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;