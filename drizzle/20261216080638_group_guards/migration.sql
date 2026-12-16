CREATE FUNCTION items_check_group_parent() RETURNS trigger AS $$
DECLARE
  parent_kind text;
  parent_user text;
BEGIN
  IF NEW."groupId" IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT "kind", "userId" INTO parent_kind, parent_user FROM "items" WHERE "id" = NEW."groupId" FOR SHARE;
  IF parent_kind IS DISTINCT FROM 'set' THEN
    RAISE EXCEPTION 'items.groupId must reference an item of kind set' USING ERRCODE = '23514';
  END IF;
  IF parent_user <> NEW."userId" THEN
    RAISE EXCEPTION 'items.groupId must reference a group owned by the same user' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER items_group_parent_check BEFORE INSERT OR UPDATE OF "groupId", "userId" ON "items"
FOR EACH ROW EXECUTE FUNCTION items_check_group_parent();--> statement-breakpoint
CREATE FUNCTION items_check_set_has_no_members() RETURNS trigger AS $$
BEGIN
  PERFORM 1 FROM "items" WHERE "id" = NEW."id" FOR UPDATE;
  IF NEW."kind" <> 'set' AND EXISTS (SELECT 1 FROM "items" WHERE "groupId" = NEW."id") THEN
    RAISE EXCEPTION 'an item with members must stay of kind set' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER items_set_kind_check BEFORE UPDATE OF "kind" ON "items"
FOR EACH ROW EXECUTE FUNCTION items_check_set_has_no_members();--> statement-breakpoint
CREATE FUNCTION items_close_group_gap() RETURNS trigger AS $$
BEGIN
  PERFORM 1 FROM "items" WHERE "id" = OLD."groupId" FOR UPDATE;
  UPDATE "items" AS i SET "position" = -r.n - 1
  FROM (
    SELECT "id", (row_number() OVER (ORDER BY "position") - 1)::int AS n
    FROM "items" WHERE "groupId" = OLD."groupId"
  ) r
  WHERE i."id" = r."id";
  UPDATE "items" SET "position" = -"position" - 1 WHERE "groupId" = OLD."groupId";
  DELETE FROM "items" WHERE "id" = OLD."groupId"
    AND NOT EXISTS (SELECT 1 FROM "items" WHERE "groupId" = OLD."groupId");
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER items_group_member_deleted AFTER DELETE ON "items"
FOR EACH ROW WHEN (OLD."groupId" IS NOT NULL) EXECUTE FUNCTION items_close_group_gap();
