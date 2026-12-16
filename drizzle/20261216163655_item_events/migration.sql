CREATE TABLE "item_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" text NOT NULL,
	"itemId" uuid NOT NULL,
	"kind" text NOT NULL,
	"source" text NOT NULL,
	"message" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "item_events_item_id_created_at_idx" ON "item_events" ("itemId","createdAt");--> statement-breakpoint
ALTER TABLE "item_events" ADD CONSTRAINT "item_events_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "item_events" ADD CONSTRAINT "item_events_itemId_items_id_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE CASCADE;