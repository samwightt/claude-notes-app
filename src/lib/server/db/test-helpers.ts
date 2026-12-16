import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { inject } from "vite-plus/test";
import { user } from "./auth-schema";

let snapshot: Promise<Blob> | undefined;

function migratedSnapshot() {
  snapshot ??= readFile(inject("migratedSnapshotPath")).then((bytes) => new Blob([bytes]));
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
