CREATE INDEX "team_event_user_id_index" ON "team_event" ("user_id");--> statement-breakpoint
CREATE INDEX "team_shared_application_application_id_index" ON "team_shared_application" ("application_id");--> statement-breakpoint
CREATE INDEX "apply_queue_event_application_id_index" ON "apply_queue_event" ("application_id");--> statement-breakpoint
CREATE INDEX "apply_queue_item_application_id_index" ON "apply_queue_item" ("application_id");