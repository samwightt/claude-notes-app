import { describe, expect, it } from "vite-plus/test";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { library } from "../library";
import { createMemoryStorage } from "../storage/test-helpers";
import { displayKey, thumbnailKey } from "../storage/keys";
import { purgeTrash } from "./purge-trash";

const now = new Date("2026-12-31T00:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

describe("purgeTrash", () => {
  it("deletes expired trashed images and their files for every user, and keeps the rest", async () => {
    const db = await createTestDb();
    const storage = createMemoryStorage();
    const alice = library(db, await createTestUser(db, "alice"));
    const bob = library(db, await createTestUser(db, "bob"));
    const put = async (key: string) => storage.put(key, new Uint8Array([1]));
    for (const key of [
      "old.png",
      thumbnailKey("old.png"),
      displayKey("old.png"),
      "new.png",
      "bob.png",
    ])
      await put(key);

    const expired = await alice.items.insert({
      kind: "image",
      mimeType: "image/png",
      storageKey: "old.png",
    });
    const recent = await alice.items.insert({
      kind: "image",
      mimeType: "image/png",
      storageKey: "new.png",
    });
    const live = await alice.items.insert({
      kind: "image",
      mimeType: "image/png",
      storageKey: `live-${Math.random()}`,
    });
    const bobs = await bob.items.insert({
      kind: "image",
      mimeType: "image/png",
      storageKey: "bob.png",
    });
    await alice.items.trash(expired.id, daysAgo(15));
    await alice.items.trash(recent.id, daysAgo(13));
    await bob.items.trash(bobs.id, daysAgo(15));

    expect(await purgeTrash({ db, storage }, now)).toBe(2);
    expect(await alice.items.find(expired.id)).toBeNull();
    expect(await bob.items.find(bobs.id)).toBeNull();
    expect(await alice.items.find(recent.id)).not.toBeNull();
    expect(await alice.items.find(live.id)).not.toBeNull();
    expect(storage.keys().sort()).toEqual(["new.png"]);
  });

  it("does nothing when nothing has expired", async () => {
    const db = await createTestDb();
    expect(await purgeTrash({ db, storage: createMemoryStorage() }, now)).toBe(0);
  });
});
