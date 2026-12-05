CREATE TABLE "sponsor_register_import" (
	"id" text PRIMARY KEY,
	"market" text NOT NULL,
	"register_name" text NOT NULL,
	"batch_id" text NOT NULL,
	"file_name" text,
	"source_url" text NOT NULL,
	"register_date" date,
	"rows_read" integer NOT NULL,
	"imported" integer NOT NULL,
	"rejected" integer NOT NULL,
	"skipped" integer NOT NULL,
	"duplicates" integer NOT NULL,
	"replaced" integer NOT NULL,
	"imported_by" text,
	"imported_by_name" text NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "sponsor_register_import_market_imported_at_index" ON "sponsor_register_import" ("market","imported_at");--> statement-breakpoint
CREATE INDEX "sponsor_register_import_imported_by_index" ON "sponsor_register_import" ("imported_by");--> statement-breakpoint
ALTER TABLE "sponsor_register_import" ADD CONSTRAINT "sponsor_register_import_imported_by_user_id_fkey" FOREIGN KEY ("imported_by") REFERENCES "user"("id") ON DELETE SET NULL;