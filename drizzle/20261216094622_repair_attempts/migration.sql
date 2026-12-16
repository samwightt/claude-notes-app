ALTER TABLE "items" ADD COLUMN "thumbnailErrorAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "thumbnailRepairs" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "ocrErrorAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "ocrRepairs" integer DEFAULT 0 NOT NULL;