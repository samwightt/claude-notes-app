import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vite-plus/test";

const folders = readdirSync("./drizzle").sort();
const target = folders.findIndex((f) => f.endsWith("_link_items"));

async function run(client: PGlite, folder: string) {
  const sql = readFileSync(`./drizzle/${folder}/migration.sql`, "utf8");
  for (const statement of sql.split("--> statement-breakpoint")) await client.exec(statement);
}

describe("link_items migration", () => {
  it("applies in one transaction to a database that already has item_kind", async () => {
    const client = new PGlite();
    for (const folder of folders.slice(0, target)) await run(client, folder);
    await client.exec(
      `INSERT INTO "user" (id, name, email, created_at, updated_at) VALUES ('u', 'U', 'u@x', now(), now())`,
    );
    await client.exec(`INSERT INTO items ("userId", kind) VALUES ('u', 'note')`);

    await client.exec("BEGIN");
    await run(client, folders[target]);
    await client.exec("COMMIT");

    const rows = await client.query<{ kind: string }>(`SELECT kind FROM items`);
    expect(rows.rows).toEqual([{ kind: "note" }]);
    await client.exec(
      `INSERT INTO items ("userId", kind, url, "normalizedUrl", "fetchStatus") VALUES ('u', 'link', 'https://a.test/', 'https://a.test/', 'pending')`,
    );
    await expect(
      client.exec(
        `INSERT INTO items ("userId", kind, url) VALUES ('u', 'note', 'https://a.test/')`,
      ),
    ).rejects.toThrow("items_link_columns_only_on_links");
  });
});
