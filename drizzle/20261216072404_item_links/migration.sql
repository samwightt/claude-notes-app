CREATE TABLE "item_links" (
	"itemA" uuid,
	"itemB" uuid,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_links_pkey" PRIMARY KEY("itemA","itemB"),
	CONSTRAINT "item_links_ordered" CHECK ("itemA" < "itemB")
);
--> statement-breakpoint
CREATE INDEX "item_links_item_b_idx" ON "item_links" ("itemB");--> statement-breakpoint
ALTER TABLE "item_links" ADD CONSTRAINT "item_links_itemA_items_id_fkey" FOREIGN KEY ("itemA") REFERENCES "items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "item_links" ADD CONSTRAINT "item_links_itemB_items_id_fkey" FOREIGN KEY ("itemB") REFERENCES "items"("id") ON DELETE CASCADE;