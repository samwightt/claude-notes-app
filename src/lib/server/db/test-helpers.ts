import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { readFile } from "node:fs/promises";
import { PGlite, type PGliteOptions } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { inject, onTestFinished } from "vite-plus/test";
import { user } from "./auth-schema";
import { pgliteExtensions } from "./pglite-extensions";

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
  const client = new PGlite({ extensions: pgliteExtensions, ...options });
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

const workerMigrations = join(
  dirname(createRequire(import.meta.url).resolve("graphile-worker")),
  "..",
  "sql",
);

/**
 * A test database that also carries graphile-worker's real schema, built from the
 * migrations that ship with the installed version.
 */
export async function createWorkerTestDb() {
  const db = await createTestDb();
  await db.execute("create schema graphile_worker");
  const files = readdirSync(workerMigrations)
    .filter((file) => /^\d+\.sql$/.test(file))
    .sort();
  for (const file of files) {
    const sql = readFileSync(join(workerMigrations, file), "utf8");
    await db.$client.exec(sql.replaceAll(":GRAPHILE_WORKER_SCHEMA", "graphile_worker"));
  }
  return db;
}

export async function addTestJob(
  db: Awaited<ReturnType<typeof createWorkerTestDb>>,
  task: string,
  payload: { itemId: string; userId: string },
  options: { maxAttempts?: number } = {},
) {
  const [row] = (
    await db.$client.query<{ id: string }>(
      "select id from graphile_worker.add_job($1, $2::json, job_key => $3, max_attempts => $4)",
      [task, JSON.stringify(payload), `${task}:${payload.itemId}`, options.maxAttempts ?? 5],
    )
  ).rows;
  return row.id;
}

export async function setTestJob(
  db: Awaited<ReturnType<typeof createWorkerTestDb>>,
  key: string,
  fields: { attempts?: number; lastError?: string; locked?: boolean },
) {
  await db.$client.query(
    `update graphile_worker._private_jobs set
       attempts = coalesce($2, attempts),
       last_error = coalesce($3, last_error),
       locked_at = case when $4 then now() else locked_at end,
       locked_by = case when $4 then 'test-worker' else locked_by end
     where key = $1`,
    [key, fields.attempts ?? null, fields.lastError ?? null, fields.locked ?? false],
  );
}
