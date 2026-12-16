import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { describe, expect, it } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { items } from "../db/schema";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { serveItemImage } from "../items/serve";
import { createMemoryStorage } from "../storage/test-helpers";
import { displayKey, thumbnailKey } from "../storage/keys";
import { UnprocessableImageError } from "../images/loader";
import { library } from "../library";
import { generateThumbnail, THUMBNAIL_SIZE } from "./thumbnail";

async function fixture(width: number, height: number) {
  return new Uint8Array(
    await sharp({
      create: { width, height, channels: 3, background: { r: 200, g: 80, b: 40 } },
    })
      .png()
      .toBuffer(),
  );
}

async function setup(width = 1600, height = 900) {
  const db = await createTestDb();
  const userId = await createTestUser(db, "u1");
  const storage = createMemoryStorage();
  const [item] = await db
    .insert(items)
    .values({ userId, kind: "image", storageKey: "images/a.png", mimeType: "image/png" })
    .returning();
  await storage.put("images/a.png", await fixture(width, height), "image/png");
  return { db, storage, item, userId };
}

async function bytes(response: Response) {
  return new Uint8Array(await response.arrayBuffer());
}

describe("generateThumbnail history", () => {
  it("records a thumbnail event for the task", async () => {
    const { db, storage, item, userId } = await setup();
    await generateThumbnail(item.id, userId, { db, storage });
    const events = await library(db, userId).events.list(item.id);
    expect(events.map((e) => [e.kind, e.source])).toEqual([
      ["thumbnail_made", "generate-thumbnail"],
    ]);
  });

  it("records a failure with its reason when the image cannot be decoded", async () => {
    const { db, storage, item, userId } = await setup();
    await storage.put("images/a.png", new Uint8Array([1, 2, 3]), "image/png");
    await expect(generateThumbnail(item.id, userId, { db, storage })).rejects.toBeInstanceOf(
      UnprocessableImageError,
    );
    const events = await library(db, userId).events.list(item.id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: "thumbnail_failed", source: "generate-thumbnail" });
    expect(events[0].message).toBe("The image could not be read");
  });
});

describe("generateThumbnail", () => {
  it("stores a downscaled webp next to the original", async () => {
    const { db, storage, item, userId } = await setup();
    expect(await generateThumbnail(item.id, userId, { db, storage })).toBe(true);
    expect(storage.keys()).toContain(thumbnailKey("images/a.png"));

    const stored = await storage.get(thumbnailKey("images/a.png"));
    expect(stored?.contentType).toBe("image/webp");
    const meta = await sharp(await bytes(new Response(stored!.body))).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(THUMBNAIL_SIZE);
    expect(meta.height).toBe(Math.round((THUMBNAIL_SIZE * 900) / 1600));
  });

  it("does not enlarge small images", async () => {
    const { db, storage, item, userId } = await setup(100, 50);
    await generateThumbnail(item.id, userId, { db, storage });
    const stored = await storage.get(thumbnailKey("images/a.png"));
    const meta = await sharp(await bytes(new Response(stored!.body))).metadata();
    expect([meta.width, meta.height]).toEqual([100, 50]);
  });

  it("applies EXIF orientation", async () => {
    const db = await createTestDb();
    const userId = await createTestUser(db, "u1");
    const storage = createMemoryStorage();
    const rotated = await sharp(await fixture(200, 100))
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    await storage.put("images/r.jpg", new Uint8Array(rotated), "image/jpeg");
    const [item] = await db
      .insert(items)
      .values({ userId, kind: "image", storageKey: "images/r.jpg", mimeType: "image/jpeg" })
      .returning();
    await generateThumbnail(item.id, userId, { db, storage });
    const stored = await storage.get(thumbnailKey("images/r.jpg"));
    const meta = await sharp(await bytes(new Response(stored!.body))).metadata();
    expect([meta.width, meta.height]).toEqual([100, 200]);
    const [saved] = await db.select().from(items).where(eq(items.id, item.id));
    expect([saved.width, saved.height]).toEqual([100, 200]);
  });

  it("marks the item permanently failed when the original is missing", async () => {
    const { db, item, userId } = await setup();
    const empty = createMemoryStorage();
    await expect(generateThumbnail(item.id, userId, { db, storage: empty })).rejects.toBeInstanceOf(
      UnprocessableImageError,
    );
    const [saved] = await db.select().from(items).where(eq(items.id, item.id));
    expect(saved.thumbnailError).toBe("original missing");
    expect(saved.thumbnailErrorAt).toBeInstanceOf(Date);
  });

  it("records the thumbnail's dimensions so the board can lay out before it loads", async () => {
    const { db, storage, item, userId } = await setup(300, 150);
    await generateThumbnail(item.id, userId, { db, storage });
    const [saved] = await db.select().from(items).where(eq(items.id, item.id));
    expect([saved.width, saved.height]).toEqual([300, 150]);
  });

  it("records only a thumbnail size when there is no display copy", async () => {
    const { db, storage, item, userId } = await setup();
    await generateThumbnail(item.id, userId, { db, storage });
    const [saved] = await db.select().from(items).where(eq(items.id, item.id));
    expect(saved.displaySizeBytes).toBeNull();
    expect(saved.thumbnailSizeBytes).toBeGreaterThan(0);
  });

  it("resets the repair counter once the thumbnail exists", async () => {
    const { db, storage, item, userId } = await setup();
    await db.update(items).set({ thumbnailRepairs: 2 }).where(eq(items.id, item.id));
    await generateThumbnail(item.id, userId, { db, storage });
    const [saved] = await db.select().from(items).where(eq(items.id, item.id));
    expect(saved.thumbnailRepairs).toBe(0);
  });

  it("skips deleted items and notes", async () => {
    const { db, storage, userId } = await setup();
    const [note] = await db.insert(items).values({ userId, kind: "note", body: "hi" }).returning();
    expect(await generateThumbnail(note.id, userId, { db, storage })).toBe(false);
    expect(
      await generateThumbnail("00000000-0000-0000-0000-000000000000", userId, { db, storage }),
    ).toBe(false);
  });
});

describe("serveItemImage", () => {
  it("serves the original and the thumbnail", async () => {
    const { db, storage, item, userId } = await setup();
    const original = await serveItemImage({ db, storage }, userId, item.id, "original");
    expect(original?.headers.get("content-type")).toBe("image/png");
    expect(await bytes(original!)).toEqual(await fixture(1600, 900));

    expect(await serveItemImage({ db, storage }, userId, item.id, "thumbnail")).toBeNull();
    await generateThumbnail(item.id, userId, { db, storage });
    const thumb = await serveItemImage({ db, storage }, userId, item.id, "thumbnail");
    expect(thumb?.headers.get("content-type")).toBe("image/webp");
  });

  it("returns null for unknown items", async () => {
    const { db, storage, userId } = await setup();
    expect(
      await serveItemImage(
        { db, storage },
        userId,
        "00000000-0000-0000-0000-000000000000",
        "original",
      ),
    ).toBeNull();
  });
});

describe("isolation between users", () => {
  it("does not serve one user's images to another", async () => {
    const { db, storage, item } = await setup();
    const other = await createTestUser(db, "u2");
    expect(await serveItemImage({ db, storage }, other, item.id, "original")).toBeNull();
    expect(await serveItemImage({ db, storage }, other, item.id, "thumbnail")).toBeNull();
  });

  it("does not generate thumbnails for another user's items", async () => {
    const { db, storage, item } = await setup();
    const other = await createTestUser(db, "u2");
    expect(await generateThumbnail(item.id, other, { db, storage })).toBe(false);
    expect(storage.keys()).not.toContain(thumbnailKey("images/a.png"));
  });
});

describe("hardening", () => {
  it("ignores ids that are not uuids", async () => {
    const { db, storage, userId } = await setup();
    expect(await generateThumbnail("nope", userId, { db, storage })).toBe(false);
    expect(await serveItemImage({ db, storage }, userId, "nope", "original")).toBeNull();
  });

  it("serves images with nosniff and a sandbox", async () => {
    const { db, storage, item, userId } = await setup();
    const response = await serveItemImage({ db, storage }, userId, item.id, "original");
    expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response?.headers.get("content-security-policy")).toBe("sandbox");
  });
});

describe("HEIC items", () => {
  async function heicSetup() {
    const db = await createTestDb();
    const userId = await createTestUser(db, "u1");
    const storage = createMemoryStorage();
    const original = new Uint8Array(
      await readFile(new URL("../images/fixtures/sample.heic", import.meta.url)),
    );
    const [item] = await db
      .insert(items)
      .values({ userId, kind: "image", storageKey: "originals/h", mimeType: "image/heic" })
      .returning();
    await storage.put("originals/h", original, "image/heic");
    return { db, storage, item, original, userId };
  }

  it("writes a webp display copy and a thumbnail, leaving the original alone", async () => {
    const { db, storage, item, userId, original } = await heicSetup();
    expect(await generateThumbnail(item.id, userId, { db, storage })).toBe(true);

    for (const key of [displayKey("originals/h"), thumbnailKey("originals/h")]) {
      const stored = await storage.get(key);
      expect(stored?.contentType).toBe("image/webp");
      const meta = await sharp(await bytes(new Response(stored!.body))).metadata();
      expect(meta.format).toBe("webp");
      expect([meta.width, meta.height]).toEqual([64, 32]);
    }
    const kept = await storage.get("originals/h");
    expect(kept?.contentType).toBe("image/heic");
    expect(await bytes(new Response(kept!.body))).toEqual(original);
  });

  it("records the size of the display copy and the thumbnail", async () => {
    const { db, storage, item, userId } = await heicSetup();
    await generateThumbnail(item.id, userId, { db, storage });
    const [saved] = await db.select().from(items).where(eq(items.id, item.id));
    const size = async (key: string) =>
      (await bytes(new Response((await storage.get(key))!.body))).byteLength;
    expect(saved.displaySizeBytes).toBe(await size(displayKey("originals/h")));
    expect(saved.thumbnailSizeBytes).toBe(await size(thumbnailKey("originals/h")));
  });

  it("serves the display copy as webp and the original as HEIC", async () => {
    const { db, storage, item, userId } = await heicSetup();
    await generateThumbnail(item.id, userId, { db, storage });
    const display = await serveItemImage({ db, storage }, userId, item.id, "display");
    expect(display?.headers.get("content-type")).toBe("image/webp");
    expect((await sharp(await bytes(display!)).metadata()).format).toBe("webp");
    const original = await serveItemImage({ db, storage }, userId, item.id, "original");
    expect(original?.headers.get("content-type")).toBe("image/heic");
  });

  it("has no display copy until the job has run", async () => {
    const { db, storage, item, userId } = await heicSetup();
    expect(await serveItemImage({ db, storage }, userId, item.id, "display")).toBeNull();
  });

  it("does not make a display copy for formats browsers already show", async () => {
    const { db, storage, item, userId } = await setup();
    await generateThumbnail(item.id, userId, { db, storage });
    expect(storage.keys()).not.toContain(displayKey("images/a.png"));
    const display = await serveItemImage({ db, storage }, userId, item.id, "display");
    expect(display?.headers.get("content-type")).toBe("image/png");
  });
});

describe("undecodable originals", () => {
  async function corrupt(mimeType: string, key: string) {
    const db = await createTestDb();
    const userId = await createTestUser(db, "u1");
    const storage = createMemoryStorage();
    const [item] = await db
      .insert(items)
      .values({ userId, kind: "image", storageKey: key, mimeType })
      .returning();
    await storage.put(key, new TextEncoder().encode("not an image"), mimeType);
    return { db, storage, item, userId };
  }

  async function errorOf(db: Awaited<ReturnType<typeof createTestDb>>, id: string) {
    const [row] = await db.select().from(items).where(eq(items.id, id));
    return row.thumbnailError;
  }

  it("fails permanently and records why for a corrupt HEIC", async () => {
    const { db, storage, item, userId } = await corrupt("image/heic", "originals/bad.heic");
    await expect(generateThumbnail(item.id, userId, { db, storage })).rejects.toBeInstanceOf(
      UnprocessableImageError,
    );
    expect(await errorOf(db, item.id)).toEqual(expect.any(String));
    expect(storage.keys()).toEqual(["originals/bad.heic"]);
  });

  it("fails permanently for a corrupt PNG", async () => {
    const { db, storage, item, userId } = await corrupt("image/png", "originals/bad.png");
    await expect(generateThumbnail(item.id, userId, { db, storage })).rejects.toThrow(item.id);
    expect(await errorOf(db, item.id)).not.toBeNull();
  });

  it("clears the recorded error once the item can be processed", async () => {
    const { db, storage, item, userId } = await setup();
    await db.update(items).set({ thumbnailError: "old" }).where(eq(items.id, item.id));
    await generateThumbnail(item.id, userId, { db, storage });
    expect(await errorOf(db, item.id)).toBeNull();
  });
});
