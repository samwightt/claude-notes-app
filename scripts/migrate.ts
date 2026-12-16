import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { getDatabaseConfig } from "../src/lib/server/config";

const db = drizzle(getDatabaseConfig().databaseUrl);
await migrate(db, { migrationsFolder: "./drizzle" });
await db.$client.end();
console.log("Migrations applied.");
