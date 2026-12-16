import { drizzle } from "drizzle-orm/node-postgres";
import { getConfig } from "../config";

export const db = drizzle(getConfig().databaseUrl);
