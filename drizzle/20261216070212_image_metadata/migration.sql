ALTER TABLE "items" ADD COLUMN "capturedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "cameraMake" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "cameraModel" text;