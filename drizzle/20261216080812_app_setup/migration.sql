CREATE TABLE "app_setup" (
	"id" integer PRIMARY KEY DEFAULT 1,
	"firstUserId" text,
	"claimedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_setup_singleton" CHECK ("id" = 1)
);
--> statement-breakpoint
ALTER TABLE "app_setup" ADD CONSTRAINT "app_setup_firstUserId_user_id_fkey" FOREIGN KEY ("firstUserId") REFERENCES "user"("id") ON DELETE SET NULL;
--> statement-breakpoint
INSERT INTO "app_setup" ("id", "firstUserId", "claimedAt")
SELECT 1, "createdBy", "createdAt" FROM "invite" WHERE "tokenHash" = 'first-user';
--> statement-breakpoint
DELETE FROM "invite" WHERE "tokenHash" = 'first-user';
