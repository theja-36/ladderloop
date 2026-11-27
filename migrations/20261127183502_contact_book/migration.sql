ALTER TABLE "outreach_contact" ADD COLUMN "relationship" text DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE "outreach_contact" ADD COLUMN "referral" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "outreach_contact" ADD COLUMN "next_follow_up_on" date;--> statement-breakpoint
ALTER TABLE "outreach_contact" ADD COLUMN "note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "outreach_contact" ADD COLUMN "profile_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "outreach_contact" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "outreach_contact" ALTER COLUMN "email_source" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "outreach_contact" ALTER COLUMN "confirmed_at" DROP NOT NULL;