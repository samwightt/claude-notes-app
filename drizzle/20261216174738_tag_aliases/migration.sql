CREATE TABLE "tag_alias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" text NOT NULL,
	"tagId" uuid NOT NULL,
	"alias" text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "tag_alias_user_id_lower_alias_unique" ON "tag_alias" ("userId",lower("alias"));--> statement-breakpoint
CREATE INDEX "tag_alias_tag_id_idx" ON "tag_alias" ("tagId");--> statement-breakpoint
ALTER TABLE "tag_alias" ADD CONSTRAINT "tag_alias_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tag_alias" ADD CONSTRAINT "tag_alias_tagId_tags_id_fkey" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE;