import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vite-plus/test";
import { items, tags } from "./schema";

async function freshDb() {
  const db = drizzle({ client: new PGlite() });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return db;
}

test("migrations apply and notes round-trip", async () => {
  const db = await freshDb();
  const [row] = await db.insert(items).values({ kind: "note", body: "hello" }).returning();
  expect(row.body).toBe("hello");
  expect(row.createdAt).toBeInstanceOf(Date);
});

test("tag names are unique", async () => {
  const db = await freshDb();
  await db.insert(tags).values({ name: "memes" });
  await expect(db.insert(tags).values({ name: "memes" })).rejects.toThrow();
});
