CREATE TABLE "password_throttle" (
	"key" text PRIMARY KEY,
	"attempts" integer DEFAULT 0 NOT NULL,
	"windowStart" bigint NOT NULL,
	"lockedUntil" bigint DEFAULT 0 NOT NULL,
	"strikes" integer DEFAULT 0 NOT NULL
);
