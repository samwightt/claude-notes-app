import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { renderCircles, renderStripes } from "../images/test-images";
import { library } from "../library";
import { createMemoryStorage } from "../storage/test-helpers";
import { stubConfigEnv } from "../test-env";
import { importMyMind } from "./mymind";

const CARDS = [
  "id,title,url,content,note,tags,created",
  'n1,Idea,,Remember this,,"work, ideas",2024-03-01T10:00:00Z',
  "l1,An article,https://example.com/post?utm_source=x,,,,2024-02-01T00:00:00Z",
  "pic1,,,,,,2024-01-05T08:00:00Z",
  "bad,,not a url,,,,",
  "empty,,,,,,",
].join("\n");

let dir: string;

beforeEach(async () => {
  stubConfigEnv();
  dir = await mkdtemp(join(tmpdir(), "mymind-"));
  await writeFile(join(dir, "cards.csv"), CARDS);
  await writeFile(join(dir, "pic1.png"), new Uint8Array(await renderCircles()));
  await writeFile(join(dir, "other.png"), new Uint8Array(await renderStripes()));
  await writeFile(join(dir, "broken.png"), "not an image");
});

afterEach(() => rm(dir, { recursive: true, force: true }));

async function setup() {
  const db = await createTestDb();
  await createTestUser(db, "u1");
  await createTestUser(db, "u2");
  const storage = createMemoryStorage();
  const enqueueImage = vi.fn<(id: string, userId: string) => Promise<void>>().mockResolvedValue();
  const enqueueLink = vi.fn<(id: string, userId: string) => Promise<void>>().mockResolvedValue();
  return { db, storage, enqueueImage, enqueueLink };
}

describe("importMyMind", () => {
  it("imports images, notes and links, keeps dates and tags, and lists failures", async () => {
    const ctx = await setup();
    const summary = await importMyMind(dir, { ...ctx, userId: "u1" });
    expect(summary.imported).toBe(4);
    expect(summary.skipped).toBe(1);
    expect(summary.failed.map((f) => f.name).sort()).toEqual(["broken.png", "cards.csv (bad)"]);

    const owned = library(ctx.db, "u1");
    const all = await owned.items.list();
    const note = all.find((i) => i.kind === "note")!;
    expect(note.body).toBe("Idea\n\nRemember this");
    expect(note.createdAt.toISOString()).toBe("2024-03-01T10:00:00.000Z");
    expect((await owned.tags.forItem(note.id)).map((t) => t.name)).toEqual(["ideas", "work"]);

    const link = all.find((i) => i.kind === "link")!;
    expect(link.url).toBe("https://example.com/post?utm_source=x");
    expect(link.fetchStatus).toBe("pending");
    expect(ctx.enqueueLink).toHaveBeenCalledWith(link.id, "u1");

    const pic = all.find((i) => i.originalName === "pic1.png")!;
    expect(pic.createdAt.toISOString()).toBe("2024-01-05T08:00:00.000Z");
    expect(ctx.enqueueImage).toHaveBeenCalledTimes(2);
  });

  it("creates nothing new when run twice", async () => {
    const ctx = await setup();
    await importMyMind(dir, { ...ctx, userId: "u1" });
    const before = (await library(ctx.db, "u1").items.list()).length;
    const again = await importMyMind(dir, { ...ctx, userId: "u1" });
    expect(again.imported).toBe(0);
    expect(again.skipped).toBe(5);
    expect((await library(ctx.db, "u1").items.list()).length).toBe(before);
  });

  it("imports the same export for another user without touching the first", async () => {
    const ctx = await setup();
    await importMyMind(dir, { ...ctx, userId: "u1" });
    const second = await importMyMind(dir, { ...ctx, userId: "u2" });
    expect(second.imported).toBe(4);
    expect((await library(ctx.db, "u1").items.list()).length).toBe(4);
    expect((await library(ctx.db, "u2").items.list()).length).toBe(4);
  });

  it("works with only files and no cards.csv", async () => {
    const ctx = await setup();
    await rm(join(dir, "cards.csv"));
    const summary = await importMyMind(dir, { ...ctx, userId: "u1" });
    expect(summary.imported).toBe(2);
  });

  it("lists a duplicate card id and queueing or tagging failures without stopping", async () => {
    const ctx = await setup();
    await writeFile(
      join(dir, "cards.csv"),
      ["id,title,url,content", "d1,One,,first", "d1,Two,,second", "d2,,https://example.org/,"].join(
        "\n",
      ),
    );
    ctx.enqueueLink.mockRejectedValue(new Error("queue down"));
    const summary = await importMyMind(dir, { ...ctx, userId: "u1" });
    expect(summary.failed).toContainEqual({
      name: "cards.csv (d1)",
      reason: "duplicate card id",
    });
    expect(summary.failed).toContainEqual({
      name: "cards.csv (d2)",
      reason: "imported, but queueing the fetch failed: queue down",
    });
    expect(summary.imported).toBe(4);
  });
});
