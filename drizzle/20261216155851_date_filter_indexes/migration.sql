DROP INDEX "items_updated_at_idx";--> statement-breakpoint
CREATE INDEX "items_user_id_updated_at_idx" ON "items" ("userId","updatedAt");--> statement-breakpoint
CREATE INDEX "items_user_id_captured_at_idx" ON "items" ("userId","capturedAt");