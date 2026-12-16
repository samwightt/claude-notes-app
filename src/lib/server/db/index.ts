import { drizzle } from "drizzle-orm/node-postgres";
import { getDatabaseConfig } from "../config";

export const db = drizzle(getDatabaseConfig().databaseUrl);
