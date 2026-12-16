CREATE TABLE "user_settings" (
	"userId" text PRIMARY KEY,
	"theme" text DEFAULT 'device' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;