ALTER TABLE "items" ADD COLUMN "importSource" text;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_user_import_source_unique" UNIQUE("userId","importSource");