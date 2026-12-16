CREATE OR REPLACE FUNCTION passkey_keep_sign_in_method() RETURNS trigger AS $$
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
  RAISE EXCEPTION 'cannot remove the last sign-in method' USING ERRCODE = 'MG001';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE OR REPLACE FUNCTION account_keep_sign_in_method() RETURNS trigger AS $$
BEGIN
  PERFORM 1 FROM "user" WHERE "id" = OLD."user_id" FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RETURN OLD;
  END IF;
  IF EXISTS (SELECT 1 FROM "passkey" WHERE "user_id" = OLD."user_id") THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'cannot remove the last sign-in method' USING ERRCODE = 'MG001';
END;
$$ LANGUAGE plpgsql;
