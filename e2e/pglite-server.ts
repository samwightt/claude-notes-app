import { createServer } from "node:http";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

const db = new PGlite();
await migrate(drizzle({ client: db }), { migrationsFolder: "./drizzle" });
await new PGLiteSocketServer({ db, port: 5433, host: "127.0.0.1" }).start();

createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/reset-users") {
    res.statusCode = 404;
    res.end();
    return;
  }
  db.query('DELETE FROM "user"').then(
    () => res.end("ok"),
    () => {
      res.statusCode = 500;
      res.end();
    },
  );
}).listen(5434, "127.0.0.1");
