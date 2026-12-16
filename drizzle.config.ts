import { defineConfig } from "drizzle-kit";
import { getConfig } from "./src/lib/server/config";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: getConfig().databaseUrl },
});
