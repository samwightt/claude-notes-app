CREATE FUNCTION passkey_keep_sign_in_method() RETURNS trigger AS $$
BEGIN
  PERFORM 1 FROM "user" WHERE "id" = OLD."user_id" FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RETURN OLD;
  END IF;
  IF EXISTS (SELECT 1 FROM "passkey" WHERE "user_id" = OLD."user_id" AND "id" <> OLD."id")
    OR EXISTS (
      SELECT 1 FROM "account"
      WHERE "user_id" = OLD."user_id" AND "provider_id" = 'credential' AND "password" IS NOT NULL
    ) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'cannot remove the last sign-in method' USING ERRCODE = '23514';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER passkey_last_sign_in_method BEFORE DELETE ON "passkey"
FOR EACH ROW EXECUTE FUNCTION passkey_keep_sign_in_method();--> statement-breakpoint
CREATE FUNCTION account_keep_sign_in_method() RETURNS trigger AS $$
BEGIN
  PERFORM 1 FROM "user" WHERE "id" = OLD."user_id" FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RETURN OLD;
  END IF;
  IF EXISTS (SELECT 1 FROM "passkey" WHERE "user_id" = OLD."user_id") THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'cannot remove the last sign-in method' USING ERRCODE = '23514';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER account_last_sign_in_method BEFORE DELETE ON "account"
FOR EACH ROW WHEN (OLD."provider_id" = 'credential' AND OLD."password" IS NOT NULL)
EXECUTE FUNCTION account_keep_sign_in_method();
