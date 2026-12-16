CREATE TYPE "item_kind" AS ENUM('note', 'image', 'set');--> statement-breakpoint
DROP TRIGGER items_set_kind_check ON "items";--> statement-breakpoint
ALTER TABLE "items" DROP CONSTRAINT "items_group_members_are_images";--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "kind" SET DATA TYPE "item_kind" USING "kind"::"item_kind";--> statement-breakpoint
CREATE TRIGGER items_set_kind_check BEFORE UPDATE OF "kind" ON "items"
FOR EACH ROW EXECUTE FUNCTION items_check_set_has_no_members();--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_group_members_are_images" CHECK ("groupId" is null or "kind" = 'image');--> statement-breakpoint
UPDATE "items" SET "mimeType" = 'application/octet-stream' WHERE "kind" = 'image' AND "mimeType" IS NULL;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_image_has_file" CHECK ("kind" <> 'image' or ("storageKey" is not null and "mimeType" is not null));