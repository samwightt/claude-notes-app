CREATE TABLE "invite" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tokenHash" text NOT NULL UNIQUE,
	"createdBy" text NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"usedAt" timestamp with time zone,
	"usedBy" text
);
--> statement-breakpoint
ALTER TABLE "invite" ADD CONSTRAINT "invite_createdBy_user_id_fkey" FOREIGN KEY ("createdBy") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "invite" ADD CONSTRAINT "invite_usedBy_user_id_fkey" FOREIGN KEY ("usedBy") REFERENCES "user"("id") ON DELETE SET NULL;