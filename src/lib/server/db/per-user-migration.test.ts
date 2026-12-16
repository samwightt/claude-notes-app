import { readdirSync, readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vite-plus/test";
import { openTestClient } from "./test-helpers";

const folders = readdirSync("./drizzle").sort();
const target = folders.findIndex((f) => f.endsWith("_per_user_library"));

async function run(client: PGlite, folder: string) {
  const sql = readFileSync(`./drizzle/${folder}/migration.sql`, "utf8");
  for (const statement of sql.split("--> statement-breakpoint")) await client.exec(statement);
}

async function legacyDb() {
  const client = openTestClient();
  for (const folder of folders.slice(0, target)) await run(client, folder);
  return client;
}

describe("per-user library migration", () => {
  it("gives existing items and tags to the first user", async () => {
    const client = await legacyDb();
    await client.exec(`
      INSERT INTO "user" (id, name, email, created_at, updated_at) VALUES
        ('first', 'First', 'a@x', '2020-01-01', '2020-01-01'),
        ('second', 'Second', 'b@x', '2021-01-01', '2021-01-01');
      INSERT INTO items (kind) VALUES ('note');
      INSERT INTO tags (name) VALUES ('memes');
    `);
    await run(client, folders[target]);
    const items = await client.query<{ userId: string }>(`SELECT "userId" FROM items`);
    const tags = await client.query<{ userId: string }>(`SELECT "userId" FROM tags`);
    expect(items.rows).toEqual([{ userId: "first" }]);
    expect(tags.rows).toEqual([{ userId: "first" }]);
  });

  it("drops ownerless rows when there are no users to give them to", async () => {
    const client = await legacyDb();
    await client.exec(
      `INSERT INTO items (kind) VALUES ('note'); INSERT INTO tags (name) VALUES ('x');`,
    );
    await run(client, folders[target]);
    expect((await client.query(`SELECT 1 FROM items`)).rows).toHaveLength(0);
    expect((await client.query(`SELECT 1 FROM tags`)).rows).toHaveLength(0);
  });
});
