ALTER TABLE "items" ADD COLUMN "updatedAt" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "items_updated_at_idx" ON "items" ("updatedAt");--> statement-breakpoint
UPDATE "items" SET "updatedAt" = "createdAt";--> statement-breakpoint
CREATE FUNCTION items_touch_updated_at() RETURNS trigger AS $$
BEGIN
  IF NEW."updatedAt" IS NOT DISTINCT FROM OLD."updatedAt" THEN
    NEW."updatedAt" = now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER items_touch_updated_at BEFORE UPDATE OF "title", "body", "ocrText", "deletedAt", "groupId", "position", "url", "normalizedUrl", "siteName", "faviconKey", "imageKey", "fetchStatus" ON "items"
FOR EACH ROW WHEN (
  OLD."title" IS DISTINCT FROM NEW."title" OR OLD."body" IS DISTINCT FROM NEW."body"
  OR OLD."ocrText" IS DISTINCT FROM NEW."ocrText" OR OLD."deletedAt" IS DISTINCT FROM NEW."deletedAt"
  OR OLD."groupId" IS DISTINCT FROM NEW."groupId" OR OLD."position" IS DISTINCT FROM NEW."position"
  OR OLD."url" IS DISTINCT FROM NEW."url" OR OLD."normalizedUrl" IS DISTINCT FROM NEW."normalizedUrl"
  OR OLD."siteName" IS DISTINCT FROM NEW."siteName" OR OLD."faviconKey" IS DISTINCT FROM NEW."faviconKey"
  OR OLD."imageKey" IS DISTINCT FROM NEW."imageKey" OR OLD."fetchStatus" IS DISTINCT FROM NEW."fetchStatus"
) EXECUTE FUNCTION items_touch_updated_at();
