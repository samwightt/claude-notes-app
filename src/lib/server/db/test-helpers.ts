import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

let snapshot: Promise<Blob | File> | undefined;

function migratedSnapshot() {
  snapshot ??= (async () => {
    const client = new PGlite();
    await migrate(drizzle({ client }), { migrationsFolder: "./drizzle" });
    return client.dumpDataDir("none");
  })();
  return snapshot;
}

export async function createTestDb() {
  const client = new PGlite({ loadDataDir: await migratedSnapshot() });
  return drizzle({ client });
}
