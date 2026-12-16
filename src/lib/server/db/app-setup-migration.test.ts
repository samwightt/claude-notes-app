import { readdirSync, readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vite-plus/test";
import { openTestClient } from "./test-helpers";

const folders = readdirSync("./drizzle").sort();
const target = folders.findIndex((f) => f.endsWith("_app_setup"));

async function run(client: PGlite, folder: string) {
  const sql = readFileSync(`./drizzle/${folder}/migration.sql`, "utf8");
  for (const statement of sql.split("--> statement-breakpoint")) await client.exec(statement);
}

async function legacyDb() {
  const client = openTestClient();
  for (const folder of folders.slice(0, target)) await run(client, folder);
  await client.exec(
    `INSERT INTO "user" (id, name, email, created_at, updated_at) VALUES ('first', 'First', 'a@x', '2020-01-01', '2020-01-01')`,
  );
  return client;
}

describe("app_setup migration", () => {
  it("turns the first-user invite row into the setup claim", async () => {
    const client = await legacyDb();
    await client.exec(
      `INSERT INTO invite ("tokenHash", "createdBy", "createdAt", "expiresAt", "usedAt", "usedBy")
       VALUES ('first-user', 'first', '2020-01-02', '2020-01-02', '2020-01-02', 'first'),
              ('real', 'first', now(), now(), NULL, NULL)`,
    );
    await run(client, folders[target]);
    const setup = await client.query<{ id: number; firstUserId: string }>(
      `SELECT id, "firstUserId" FROM app_setup`,
    );
    const invites = await client.query<{ tokenHash: string }>(`SELECT "tokenHash" FROM invite`);
    expect(setup.rows).toEqual([{ id: 1, firstUserId: "first" }]);
    expect(invites.rows).toEqual([{ tokenHash: "real" }]);
  });

  it("leaves app_setup empty when no one has registered", async () => {
    const client = openTestClient();
    for (const folder of folders.slice(0, target + 1)) await run(client, folder);
    expect((await client.query(`SELECT 1 FROM app_setup`)).rows).toHaveLength(0);
  });
});
