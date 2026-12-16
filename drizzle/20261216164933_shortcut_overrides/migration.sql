CREATE TABLE "shortcut_overrides" (
	"userId" text,
	"actionId" text,
	"keys" text[] NOT NULL,
	CONSTRAINT "shortcut_overrides_pkey" PRIMARY KEY("userId","actionId")
);
--> statement-breakpoint
ALTER TABLE "shortcut_overrides" ADD CONSTRAINT "shortcut_overrides_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;