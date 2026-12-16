import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { user } from "../db/auth-schema";
import { realPostgresAvailable, startRealPostgres } from "../db/real-postgres";
import { library } from ".";

describe.skipIf(!realPostgresAvailable && !process.env.CI)("search on a real Postgres", () => {
  let server: Awaited<ReturnType<typeof startRealPostgres>>;

  beforeAll(async () => {
    server = await startRealPostgres();
    await server.db.insert(user).values({ id: "u1", name: "u1", email: "u1@example.com" });
  }, 60_000);

  afterAll(async () => {
    await server?.stop();
  }, 30_000);

  it("finds words, prefixes, typos and tags after the migrations ran", async () => {
    const mine = library(server.db, "u1");
    const kitchen = await mine.items.insert({ kind: "note", body: "Replace the kitchen cabinets" });
    const photo = await mine.items.insert({
      kind: "image",
      storageKey: "images/a",
      mimeType: "image/png",
    });
    await mine.tags.addToItem(photo.id, "holiday");
    const page = { limit: 10, offset: 0 };
    const found = async (query: string) =>
      (await mine.items.search(query, page)).items.map((item) => item.id);

    expect(await found("cabinets")).toEqual([kitchen.id]);
    expect(await found("cabin")).toEqual([kitchen.id]);
    expect(await found("kitchn")).toEqual([kitchen.id]);
    expect(await found("holiday")).toEqual([photo.id]);
    expect(await found("nothing here")).toEqual([]);
  });
});
