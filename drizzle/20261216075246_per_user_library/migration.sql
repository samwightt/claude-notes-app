ALTER TABLE "tags" DROP CONSTRAINT "tags_name_key";--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "userId" text;--> statement-breakpoint
UPDATE "items" SET "userId" = (SELECT "id" FROM "user" ORDER BY "created_at" LIMIT 1);--> statement-breakpoint
DELETE FROM "items" WHERE "userId" IS NULL;--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "userId" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tags" ADD COLUMN "userId" text;--> statement-breakpoint
UPDATE "tags" SET "userId" = (SELECT "id" FROM "user" ORDER BY "created_at" LIMIT 1);--> statement-breakpoint
DELETE FROM "tags" WHERE "userId" IS NULL;--> statement-breakpoint
ALTER TABLE "tags" ALTER COLUMN "userId" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tags" ADD CONSTRAINT "tags_user_id_name_unique" UNIQUE("userId","name");--> statement-breakpoint
CREATE INDEX "items_user_id_created_at_idx" ON "items" ("userId","createdAt");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tags" ADD CONSTRAINT "tags_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;