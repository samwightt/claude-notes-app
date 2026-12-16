import { createServer, type ServerResponse } from "node:http";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { pgliteExtensions } from "../src/lib/server/db/pglite-extensions";

const db = new PGlite({ extensions: pgliteExtensions });
await migrate(drizzle({ client: db }), { migrationsFolder: "./drizzle" });
await new PGLiteSocketServer({ db, port: 5433, host: "127.0.0.1", maxConnections: 10 }).start();

function reply(res: ServerResponse, work: Promise<unknown>) {
  work.then(
    () => res.end("ok"),
    () => {
      res.statusCode = 500;
      res.end();
    },
  );
}

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (req.method !== "POST") {
    res.statusCode = 404;
    res.end();
  } else if (url.pathname === "/reset-users") {
    reply(
      res,
      db.exec('DELETE FROM "user"; DELETE FROM rate_limit; DELETE FROM password_throttle;'),
    );
  } else if (url.pathname === "/seed-images") {
    const count = Number(url.searchParams.get("count"));
    reply(
      res,
      db.query(
        `INSERT INTO items ("userId", kind, "storageKey", "mimeType", "originalName", "createdAt")
         SELECT (SELECT id FROM "user" LIMIT 1), 'image', 'seed/img-' || n, 'image/png', 'img-' || n || '.png', now() - n * interval '1 minute'
         FROM generate_series(1, $1::int) AS n`,
        [count],
      ),
    );
  } else {
    res.statusCode = 404;
    res.end();
  }
}).listen(5434, "127.0.0.1");
