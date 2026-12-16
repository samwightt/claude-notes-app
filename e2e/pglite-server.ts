import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

const db = new PGlite();
await migrate(drizzle({ client: db }), { migrationsFolder: "./drizzle" });
await new PGLiteSocketServer({ db, port: 5433, host: "127.0.0.1" }).start();
