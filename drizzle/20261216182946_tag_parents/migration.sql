CREATE TABLE "tag_parent" (
	"userId" text NOT NULL,
	"childId" uuid,
	"parentId" uuid,
	CONSTRAINT "tag_parent_pkey" PRIMARY KEY("childId","parentId"),
	CONSTRAINT "tag_parent_distinct" CHECK ("childId" <> "parentId")
);
--> statement-breakpoint
CREATE INDEX "tag_parent_parent_id_idx" ON "tag_parent" ("parentId");--> statement-breakpoint
CREATE INDEX "tag_parent_user_id_idx" ON "tag_parent" ("userId");--> statement-breakpoint
ALTER TABLE "tag_parent" ADD CONSTRAINT "tag_parent_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tag_parent" ADD CONSTRAINT "tag_parent_childId_tags_id_fkey" FOREIGN KEY ("childId") REFERENCES "tags"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tag_parent" ADD CONSTRAINT "tag_parent_parentId_tags_id_fkey" FOREIGN KEY ("parentId") REFERENCES "tags"("id") ON DELETE CASCADE;