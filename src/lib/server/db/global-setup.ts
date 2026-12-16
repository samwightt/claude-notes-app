import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { TestProject } from "vite-plus/test/node";

declare module "vite-plus/test" {
  interface ProvidedContext {
    migratedSnapshotPath: string;
  }
}

export default async function setup(project: TestProject) {
  const dir = await mkdtemp(join(tmpdir(), "magpie-test-db-"));
  const path = join(dir, "snapshot.tar");

  const client = new PGlite();
  await migrate(drizzle({ client }), { migrationsFolder: "./drizzle" });
  const dump = await client.dumpDataDir("none");
  await client.close();
  await writeFile(path, Buffer.from(await dump.arrayBuffer()));

  project.provide("migratedSnapshotPath", path);
  return () => rm(dir, { recursive: true, force: true });
}
