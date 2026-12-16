CREATE TYPE "link_fetch_status" AS ENUM('pending', 'ready', 'failed');--> statement-breakpoint
ALTER TYPE "item_kind" ADD VALUE 'link';--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "url" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "normalizedUrl" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "siteName" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "faviconKey" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "imageKey" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "fetchStatus" "link_fetch_status";--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "fetchError" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "fetchedAt" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "items_user_id_normalized_url_idx" ON "items" ("userId","normalizedUrl");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_link_has_url" CHECK ("kind"::text <> 'link' or (coalesce("url" ~* '^https?://[^[:space:]]+$', false) and coalesce("normalizedUrl" ~* '^https?://[^[:space:]]+$', false) and "fetchStatus" is not null));--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_link_columns_only_on_links" CHECK ("kind"::text = 'link' or ("url" is null and "normalizedUrl" is null and "siteName" is null and "faviconKey" is null and "imageKey" is null and "fetchStatus" is null and "fetchError" is null and "fetchedAt" is null));