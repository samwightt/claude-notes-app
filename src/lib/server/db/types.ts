import type { EmptyRelations } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgliteDatabase } from "drizzle-orm/pglite";

export type Database = NodePgDatabase<EmptyRelations> | PgliteDatabase<EmptyRelations>;
