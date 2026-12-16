import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

function findBinDir() {
  const root = "/usr/lib/postgresql";
  if (!existsSync(root)) return undefined;
  const versions = readdirSync(root).sort((a, b) => Number(b) - Number(a));
  return versions.map((v) => join(root, v, "bin")).find((dir) => existsSync(join(dir, "initdb")));
}

export const realPostgresAvailable = findBinDir() !== undefined;

export async function startRealPostgres() {
  const bin = findBinDir();
  if (!bin) throw new Error("PostgreSQL server binaries are not installed");
  const dir = mkdtempSync(join(tmpdir(), "magpie-pg-"));
  const isRoot = process.getuid?.() === 0;
  if (isRoot) execFileSync("chown", ["postgres", dir]);
  const asServerUser = (command: string, args: string[]): [string, string[]] =>
    isRoot ? ["runuser", ["-u", "postgres", "--", command, ...args]] : [command, args];
  const data = join(dir, "data");
  execFileSync(
    ...asServerUser(join(bin, "initdb"), ["-D", data, "-A", "trust", "-U", "postgres"]),
    {
      stdio: "pipe",
    },
  );
  const server: ChildProcess = spawn(
    ...asServerUser(join(bin, "postgres"), ["-D", data, "-k", dir, "-h", "", "-c", "fsync=off"]),
    { stdio: "ignore", detached: true },
  );
  const pool = new pg.Pool({ host: dir, user: "postgres", database: "postgres", max: 8 });
  for (let attempt = 0; ; attempt++) {
    try {
      await pool.query("select 1");
      break;
    } catch (error) {
      if (attempt > 100) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  const db = drizzle({ client: pool });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return {
    db,
    pool,
    async stop() {
      await pool.end();
      process.kill(-server.pid!, "SIGINT");
      await new Promise((resolve) => server.once("exit", resolve));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
