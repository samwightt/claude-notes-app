import { readFile } from "node:fs/promises";
import { PGlite, type PGliteOptions } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { inject, onTestFinished } from "vite-plus/test";
import { user } from "./auth-schema";

let snapshot: Promise<Blob> | undefined;
const open = new Set<PGlite>();

function migratedSnapshot() {
  snapshot ??= readFile(inject("migratedSnapshotPath")).then((bytes) => new Blob([bytes]));
  return snapshot;
}

async function release(client: PGlite) {
  open.delete(client);
  if (!client.closed) await client.close();
}

/**
 * Opens a PGlite client that is closed automatically: when the test that opened
 * it finishes, or at the end of the file when opened outside a test (beforeAll).
 */
export function openTestClient(options?: PGliteOptions) {
  const client = new PGlite(options);
  open.add(client);
  try {
    onTestFinished(() => release(client));
  } catch {
    // opened in beforeAll: closed by closeOpenTestClients in the setup file
  }
  return client;
}

export async function closeOpenTestClients() {
  await Promise.all([...open].map(release));
}

export function openTestClientCount() {
  return open.size;
}

export async function createTestDb() {
  const client = openTestClient({ loadDataDir: await migratedSnapshot() });
  return drizzle({ client });
}

export async function createTestUser(db: Awaited<ReturnType<typeof createTestDb>>, id: string) {
  await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
  return id;
}

export function imageFile(name = crypto.randomUUID()) {
  return { storageKey: `images/${name}`, mimeType: "image/png" };
}
