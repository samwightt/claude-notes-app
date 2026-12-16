import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { user } from "./auth-schema";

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

export async function createTestUser(db: Awaited<ReturnType<typeof createTestDb>>, id: string) {
  await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
  return id;
}

export function imageFile(name = crypto.randomUUID()) {
  return { storageKey: `images/${name}`, mimeType: "image/png" };
}
