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
ALTER TABLE "tag_alias" ADD CONSTRAINT "tag_alias_tagId_tags_id_fkey" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE FUNCTION tag_names_are_unambiguous() RETURNS trigger AS $$
DECLARE
  candidate text;
BEGIN
  IF TG_TABLE_NAME = 'tags' THEN candidate := NEW."name"; ELSE candidate := NEW."alias"; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(NEW."userId" || ':' || lower(candidate)));
  IF TG_TABLE_NAME = 'tags' THEN
    IF EXISTS (SELECT 1 FROM "tag_alias" WHERE "userId" = NEW."userId" AND lower("alias") = lower(candidate)) THEN
      RAISE EXCEPTION 'tag name "%" is already an alias', candidate USING ERRCODE = '23505';
    END IF;
  ELSE
    IF EXISTS (SELECT 1 FROM "tags" WHERE "userId" = NEW."userId" AND lower("name") = lower(candidate)) THEN
      RAISE EXCEPTION 'alias "%" is already a tag name', candidate USING ERRCODE = '23505';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER tags_names_are_unambiguous BEFORE INSERT OR UPDATE OF "name" ON "tags"
FOR EACH ROW EXECUTE FUNCTION tag_names_are_unambiguous();--> statement-breakpoint
CREATE TRIGGER tag_alias_names_are_unambiguous BEFORE INSERT OR UPDATE OF "alias" ON "tag_alias"
FOR EACH ROW EXECUTE FUNCTION tag_names_are_unambiguous();
