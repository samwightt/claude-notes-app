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
    (result) => res.end(typeof result === "string" ? result : "ok"),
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
  } else if (url.pathname === "/seed-memories") {
    reply(
      res,
      db.query(
        `INSERT INTO items ("userId", kind, title, body, "createdAt")
         SELECT (SELECT id FROM "user" LIMIT 1), 'note', 'Memory ' || n, 'A note from ' || n || ' years ago',
           date_trunc('day', now()) + interval '12 hours' - n * interval '1 year'
         FROM unnest(ARRAY[1, 3]) AS n`,
      ),
    );
  } else if (url.pathname === "/seed-group") {
    const count = Number(url.searchParams.get("count"));
    reply(
      res,
      db
        .query(
          `WITH g AS (
           INSERT INTO items ("userId", kind, title, body)
           VALUES ((SELECT id FROM "user" LIMIT 1), 'set', 'Road trip', 'Photos from the drive')
           RETURNING id, "userId"
         )
         INSERT INTO items ("userId", kind, "storageKey", "mimeType", "originalName", "groupId", position)
         SELECT g."userId", 'image', 'seed/grp-' || n, 'image/png', 'grp-' || n || '.png', g.id, n - 1
         FROM g, generate_series(1, $1::int) AS n`,
          [count],
        )
        .then(async () => {
          const { rows } = await db.query<{ id: string }>(
            "SELECT id FROM items WHERE kind = 'set' ORDER BY \"createdAt\" DESC LIMIT 1",
          );
          return rows[0].id;
        }),
    );
  } else {
    res.statusCode = 404;
    res.end();
  }
}).listen(5434, "127.0.0.1");
