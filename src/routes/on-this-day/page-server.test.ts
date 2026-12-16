import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { createTestUser } from "../../lib/server/db/test-helpers";
import { library } from "../../lib/server/library";

vi.mock("../../lib/server/db", async () => {
  const { createTestDb } = await import("../../lib/server/db/test-helpers");
  return { db: await createTestDb() };
});

const { db } = await import("../../lib/server/db");
const { load } = await import("./+page.server");

const run = (user: unknown, query = "") =>
  load({
    locals: { user },
    url: new URL(`http://x/on-this-day${query}`),
  } as never) as Promise<{
    field: string;
    tz: number;
    hasTz: boolean;
    groups: { label: string; items: { id: string }[] }[];
  }>;

const lastYear = new Date();
lastYear.setUTCFullYear(lastYear.getUTCFullYear() - 1);
lastYear.setUTCHours(12, 0, 0, 0);

let mine = "";

describe("/on-this-day load", () => {
  beforeAll(async () => {
    await createTestUser(db as never, "alice");
    await createTestUser(db as never, "bob");
    mine = (
      await library(db as never, "alice").items.insert({
        kind: "note",
        body: "memory",
        createdAt: lastYear,
      })
    ).id;
    await library(db as never, "bob").items.insert({
      kind: "note",
      body: "theirs",
      createdAt: lastYear,
    });
  });

  it("rejects a signed-out visitor", async () => {
    await expect(run(null)).rejects.toMatchObject({ status: 401 });
  });

  it("lists only the signed-in user's items from earlier years, grouped by year", async () => {
    const data = await run({ id: "alice" });
    expect(data.groups.map((g) => g.label)).toEqual(["1 year ago"]);
    expect(data.groups[0].items.map((i) => i.id)).toEqual([mine]);
    expect(data.hasTz).toBe(false);
  });

  it("reports the offset and field it was given", async () => {
    const data = await run({ id: "alice" }, "?tz=0&field=taken");
    expect(data).toMatchObject({ tz: 0, field: "taken", hasTz: true, groups: [] });
  });
});
