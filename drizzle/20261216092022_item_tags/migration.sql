CREATE TABLE "item_tags" (
	"itemId" uuid,
	"tagId" uuid,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_tags_pkey" PRIMARY KEY("itemId","tagId")
);
--> statement-breakpoint
CREATE INDEX "item_tags_tag_id_idx" ON "item_tags" ("tagId");--> statement-breakpoint
CREATE UNIQUE INDEX "tags_user_id_lower_name_unique" ON "tags" ("userId",lower("name"));--> statement-breakpoint
ALTER TABLE "item_tags" ADD CONSTRAINT "item_tags_itemId_items_id_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "item_tags" ADD CONSTRAINT "item_tags_tagId_tags_id_fkey" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE;