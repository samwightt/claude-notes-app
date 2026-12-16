ALTER TABLE "items" ADD COLUMN "contentSha256" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "perceptualHash" text;--> statement-breakpoint
CREATE INDEX "items_content_sha256_idx" ON "items" ("contentSha256");