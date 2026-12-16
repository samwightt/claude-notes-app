ALTER TABLE "items" ADD COLUMN "originalName" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "mimeType" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "sizeBytes" bigint;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "fileLastModified" timestamp with time zone;