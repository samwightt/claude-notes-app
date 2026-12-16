CREATE TABLE "sweep_runs" (
	"task" text PRIMARY KEY,
	"ranAt" timestamp with time zone NOT NULL,
	"durationMs" integer NOT NULL,
	"ok" boolean NOT NULL,
	"summary" text,
	"error" text
);
