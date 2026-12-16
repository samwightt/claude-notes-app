import { drizzle } from "drizzle-orm/node-postgres";

// Tests set DATABASE_URL=pglite:// to run against in-memory PGlite (no Docker needed).
// PGlite has no pg_search, so search features need the real ParadeDB container.
async function connect() {
  const url = process.env.DATABASE_URL!;
  if (url.startsWith("pglite:")) {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const client = new PGlite();
    const pg = drizzlePglite({ client });
    await migrate(pg, { migrationsFolder: "./drizzle" });
    return pg as unknown as ReturnType<typeof drizzle>;
  }
  return drizzle(url);
}

export const db = await connect();
