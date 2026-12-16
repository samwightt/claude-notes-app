import { defineConfig } from "drizzle-kit";
import { getDatabaseConfig } from "./src/lib/server/config";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: getDatabaseConfig().databaseUrl },
});
