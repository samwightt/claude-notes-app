ALTER TABLE "items" ADD COLUMN "groupId" uuid;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "position" integer;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_group_position_unique" UNIQUE("groupId","position");--> statement-breakpoint
CREATE INDEX "items_group_id_idx" ON "items" ("groupId");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_groupId_items_id_fkey" FOREIGN KEY ("groupId") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_group_position_paired" CHECK (("groupId" is null) = ("position" is null));--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_group_members_are_images" CHECK ("groupId" is null or "kind" = 'image');