import { library } from "./library";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "./db/schema";
import { createTestDb, createTestUser } from "./db/test-helpers";
import { resetConfig } from "./config";
import { createMemoryStorage } from "./storage/test-helpers";
import { addMember, createGroup, getGroup } from "./groups";
import { stubConfigEnv } from "./test-env";
import { saveImageUpload, saveImageUploadIntoGroup, sniffImageType, UploadError } from "./uploads";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0];

const file = (bytes: number[] | string, name: string, type = "") =>
  new File([typeof bytes === "string" ? bytes : new Uint8Array(bytes)], name, { type });

beforeEach(() => stubConfigEnv());
afterEach(() => {
  vi.unstubAllEnvs();
  resetConfig();
});

async function setup() {
  const db = await createTestDb();
  const storage = createMemoryStorage();
  await createTestUser(db, "u1");
  return { db, storage };
}

describe("saveImageUpload history", () => {
  it("records an uploaded event by the user", async () => {
    const { db, storage } = await setup();
    const { id } = await saveImageUpload({
      db,
      userId: "u1",
      storage,
      file: file(PNG, "meme.png", "image/png"),
    });
    const events = await library(db, "u1").events.list(id);
    expect(events.map((e) => [e.kind, e.source])).toEqual([["uploaded", "user"]]);
  });
});

describe("saveImageUpload quotas", () => {
  it("refuses an upload past the item limit with a 413 and stores nothing", async () => {
    stubConfigEnv({ MAX_ITEMS_PER_USER: "1" });
    const { db, storage } = await setup();
    const input = { db, userId: "u1", storage, file: file(PNG, "a.png", "image/png") };
    await saveImageUpload(input);
    await expect(saveImageUpload(input)).rejects.toMatchObject({ status: 413 });
    expect(await library(db, "u1").itemCount()).toBe(1);
  });

  it("refuses an upload past the storage limit", async () => {
    stubConfigEnv({ MAX_STORAGE_BYTES_PER_USER: "20" });
    const { db, storage } = await setup();
    await expect(
      saveImageUpload({ db, userId: "u1", storage, file: file(PNG, "a.png", "image/png") }),
    ).resolves.toBeDefined();
    await expect(
      saveImageUpload({ db, userId: "u1", storage, file: file(PNG, "b.png", "image/png") }),
    ).rejects.toBeInstanceOf(UploadError);
  });
});

describe("saveImageUpload", () => {
  it("stores a PNG and creates one item with its metadata", async () => {
    const { db, storage } = await setup();
    const { id } = await saveImageUpload({
      db,
      userId: "u1",
      storage,
      file: file(PNG, "meme.png", "image/png"),
      lastModified: Date.UTC(2024, 0, 2),
    });
    const rows = await db.select().from(items);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id,
      kind: "image",
      originalName: "meme.png",
      mimeType: "image/png",
      sizeBytes: PNG.length,
    });
    expect(rows[0].fileLastModified?.toISOString()).toBe("2024-01-02T00:00:00.000Z");
    expect(storage.keys()).toEqual([rows[0].storageKey]);
  });

  it("detects JPEG from content, not the client-supplied type", async () => {
    const { db, storage } = await setup();
    await saveImageUpload({ db, userId: "u1", storage, file: file(JPEG, "a.bin", "text/plain") });
    const [row] = await db.select().from(items);
    expect(row.mimeType).toBe("image/jpeg");
    expect(row.fileLastModified).toBeNull();
  });

  it("rejects non-images and creates nothing", async () => {
    const { db, storage } = await setup();
    await expect(
      saveImageUpload({
        db,
        userId: "u1",
        storage,
        file: file("<html></html>", "x.png", "image/png"),
      }),
    ).rejects.toMatchObject({ status: 415 });
    expect(await db.select().from(items)).toHaveLength(0);
    expect(storage.keys()).toHaveLength(0);
  });

  it("rejects oversized files and creates nothing", async () => {
    const { db, storage } = await setup();
    const promise = saveImageUpload({
      db,
      userId: "u1",
      storage,
      file: file(PNG, "big.png"),
      maxBytes: 4,
    });
    await expect(promise).rejects.toBeInstanceOf(UploadError);
    await expect(promise).rejects.toMatchObject({ status: 413 });
    expect(await db.select().from(items)).toHaveLength(0);
    expect(storage.keys()).toHaveLength(0);
  });

  it("rejects empty files", async () => {
    const { db, storage } = await setup();
    await expect(
      saveImageUpload({ db, userId: "u1", storage, file: file([], "e.png") }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("removes the stored object if the insert fails", async () => {
    const { db: real, storage } = await setup();
    const db = new Proxy(real, {
      get: (target, prop, receiver) =>
        prop === "insert"
          ? () => ({ values: () => ({ returning: () => Promise.reject(new Error("db down")) }) })
          : Reflect.get(target, prop, receiver),
    });
    await expect(
      saveImageUpload({ db: db as never, userId: "u1", storage, file: file(PNG, "a.png") }),
    ).rejects.toThrow("db down");
    expect(storage.keys()).toHaveLength(0);
  });
});

describe("saveImageUpload duplicates", () => {
  it("stores the SHA-256 and still saves a repeated upload, reporting the earlier item", async () => {
    const { db, storage } = await setup();
    const first = await saveImageUpload({ db, userId: "u1", storage, file: file(PNG, "a.png") });
    const second = await saveImageUpload({ db, userId: "u1", storage, file: file(PNG, "b.png") });
    const other = await saveImageUpload({ db, userId: "u1", storage, file: file(JPEG, "c.jpg") });

    expect(first.exactDuplicates).toEqual([]);
    expect(second.id).not.toBe(first.id);
    expect(second.exactDuplicates).toEqual([first.id]);
    expect(other.exactDuplicates).toEqual([]);
    const rows = await db.select().from(items);
    expect(rows).toHaveLength(3);
    expect(rows.find((r) => r.id === first.id)?.contentSha256).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("saveImageUpload duplicates across users", () => {
  it("does not report another user's identical upload", async () => {
    const { db, storage } = await setup();
    await createTestUser(db, "u2");
    await saveImageUpload({ db, userId: "u1", storage, file: file(PNG, "a.png") });
    const mine = await saveImageUpload({ db, userId: "u2", storage, file: file(PNG, "a.png") });
    expect(mine.exactDuplicates).toEqual([]);
  });
});

describe("saveImageUpload when the duplicate lookup fails", () => {
  it("still saves the upload and reports no duplicates", async () => {
    const { db, storage } = await setup();
    let inserted = false;
    const flaky = new Proxy(db, {
      get: (target, prop, receiver) => {
        if (prop === "insert") {
          inserted = true;
        } else if (prop === "select" && inserted) {
          return () => {
            throw new Error("lookup down");
          };
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    const result = await saveImageUpload({
      db: flaky as never,
      userId: "u1",
      storage,
      file: file(PNG, "a.png"),
    });
    expect(result.exactDuplicates).toEqual([]);
    expect(await db.select().from(items)).toHaveLength(1);
  });
});

describe("saveImageUpload metadata", () => {
  it("stores extracted EXIF metadata on the item", async () => {
    const { db, storage } = await setup();
    const bytes = readFileSync(new URL("./images/fixtures/with-exif.jpg", import.meta.url));
    await saveImageUpload({
      db,
      userId: "u1",
      storage,
      file: new File([bytes], "photo.jpg", { type: "image/jpeg" }),
    });
    const [row] = await db.select().from(items);
    expect(row.capturedAt).toBeInstanceOf(Date);
    expect(row.cameraMake).toBeTruthy();
    expect(row.latitude).not.toBeNull();
  });
});

describe("saveImageUpload input hygiene", () => {
  it("ignores an out-of-range lastModified and cleans the file name", async () => {
    const { db, storage } = await setup();
    await saveImageUpload({
      db,
      userId: "u1",
      storage,
      file: file(PNG, "bad\0name.png"),
      lastModified: 1e17,
    });
    const [row] = await db.select().from(items);
    expect(row.fileLastModified).toBeNull();
    expect(row.originalName).toBe("badname.png");
  });
});

describe("saveImageUpload ownership", () => {
  it("stores the item under the uploading user only", async () => {
    const { db, storage } = await setup();
    await createTestUser(db, "u2");
    const { id } = await saveImageUpload({ db, userId: "u2", storage, file: file(PNG, "a.png") });
    const [row] = await db.select().from(items);
    expect(row).toMatchObject({ id, userId: "u2" });
  });
});

describe("sniffImageType", () => {
  it("recognises WebP and AVIF", () => {
    const webp = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];
    const avif = [0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66];
    expect(sniffImageType(new Uint8Array(webp))).toBe("image/webp");
    expect(sniffImageType(new Uint8Array(avif))).toBe("image/avif");
    expect(sniffImageType(new Uint8Array([1, 2, 3]))).toBeNull();
  });

  const ftyp = (brand: string) => [
    0,
    0,
    0,
    0x1c,
    0x66,
    0x74,
    0x79,
    0x70,
    ...[...brand].map((c) => c.charCodeAt(0)),
  ];

  it.each(["heic", "heix", "hevc", "heim"])("recognises the %s brand as HEIC", (brand) => {
    expect(sniffImageType(new Uint8Array(ftyp(brand)))).toBe("image/heic");
  });

  it.each(["mif1", "msf1"])("recognises the %s brand as HEIF", (brand) => {
    expect(sniffImageType(new Uint8Array(ftyp(brand)))).toBe("image/heif");
  });

  it("treats mif1 files that list avif as compatible as AVIF", () => {
    const bytes = [
      0,
      0,
      0,
      0x18,
      ...ftyp("mif1").slice(4),
      0,
      0,
      0,
      0,
      0x6d,
      0x69,
      0x66,
      0x31,
      0x61,
      0x76,
      0x69,
      0x66,
    ];
    expect(sniffImageType(new Uint8Array(bytes))).toBe("image/avif");
  });

  it("rejects other ISO media brands such as video", () => {
    expect(sniffImageType(new Uint8Array(ftyp("isom")))).toBeNull();
  });

  it("recognises the real HEIC fixture", async () => {
    expect(sniffImageType(await heicFixture())).toBe("image/heic");
  });
});

async function heicFixture() {
  return new Uint8Array(await readFile(new URL("./images/fixtures/sample.heic", import.meta.url)));
}

describe("saveImageUpload with HEIC", () => {
  it("stores the untouched original with its HEIC type and reads EXIF", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    const storage = createMemoryStorage();
    const bytes = await heicFixture();
    const { id } = await saveImageUpload({
      db,
      userId: "u1",
      storage,
      file: new File([bytes], "IMG_0001.HEIC"),
    });
    const [item] = await db.select().from(items);
    expect(item.id).toBe(id);
    expect(item.mimeType).toBe("image/heic");
    expect(item.cameraMake).toBe("TestCam");
    const stored = await storage.get(item.storageKey!);
    expect(new Uint8Array(await new Response(stored!.body).arrayBuffer())).toEqual(bytes);
  });
});

describe("saveImageUploadIntoGroup", () => {
  const upload = (
    db: Awaited<ReturnType<typeof createTestDb>>,
    storage: never,
    targetId: string,
    afterItemId?: string,
  ) =>
    saveImageUploadIntoGroup({
      db,
      userId: "u1",
      storage,
      file: file(PNG, "new.png"),
      targetId,
      afterItemId,
    });

  it("stores the file and appends it to an existing group", async () => {
    const { db, storage } = await setup();
    const group = await createGroup(db, "u1");
    const first = (await saveImageUpload({ db, userId: "u1", storage, file: file(PNG, "a.png") }))
      .id;
    await addMember(db, "u1", group.id, first);
    const result = await upload(db, storage as never, group.id);
    expect(result.groupId).toBe(group.id);
    expect((await getGroup(db, "u1", group.id))!.members.map((m) => m.id)).toEqual([
      first,
      result.id,
    ]);
    expect(storage.keys()).toHaveLength(2);
  });

  it("converts a single image target into a set", async () => {
    const { db, storage } = await setup();
    const first = (await saveImageUpload({ db, userId: "u1", storage, file: file(PNG, "a.png") }))
      .id;
    const result = await upload(db, storage as never, first);
    const members = (await getGroup(db, "u1", result.groupId))!.members;
    expect(members.map((m) => m.id)).toEqual([first, result.id]);
  });

  it("inserts after a given member", async () => {
    const { db, storage } = await setup();
    const group = await createGroup(db, "u1");
    const ids = [];
    for (const n of ["a", "b"]) {
      const id = (await saveImageUpload({ db, userId: "u1", storage, file: file(PNG, `${n}.png`) }))
        .id;
      await addMember(db, "u1", group.id, id);
      ids.push(id);
    }
    const result = await upload(db, storage as never, group.id, ids[0]);
    expect((await getGroup(db, "u1", group.id))!.members.map((m) => m.id)).toEqual([
      ids[0],
      result.id,
      ids[1],
    ]);
  });

  it("rejects an afterItemId outside the target without storing anything", async () => {
    const { db, storage } = await setup();
    const group = await createGroup(db, "u1");
    const stray = (await saveImageUpload({ db, userId: "u1", storage, file: file(PNG, "s.png") }))
      .id;
    await expect(upload(db, storage as never, group.id, stray)).rejects.toMatchObject({
      status: 400,
    });
    expect(storage.keys()).toHaveLength(1);
    expect(await db.select().from(items)).toHaveLength(2);
  });

  it("rejects an afterItemId that is the set itself", async () => {
    const { db, storage } = await setup();
    const group = await createGroup(db, "u1");
    await expect(upload(db, storage as never, group.id, group.id)).rejects.toMatchObject({
      status: 400,
    });
    expect(storage.keys()).toEqual([]);
  });

  it("leaves group and storage unchanged when the target is missing", async () => {
    const { db, storage } = await setup();
    await expect(upload(db, storage as never, crypto.randomUUID())).rejects.toMatchObject({
      status: 404,
    });
    expect(await db.select().from(items)).toHaveLength(0);
    expect(storage.keys()).toEqual([]);
  });

  it("does not store non-images", async () => {
    const { db, storage } = await setup();
    const group = await createGroup(db, "u1");
    await expect(
      saveImageUploadIntoGroup({
        db,
        userId: "u1",
        storage,
        file: file("hi", "a.txt"),
        targetId: group.id,
      }),
    ).rejects.toBeInstanceOf(UploadError);
    expect(storage.keys()).toEqual([]);
  });

  it("cannot target another user's group and stores nothing", async () => {
    const { db, storage } = await setup();
    await createTestUser(db, "u2");
    const theirs = await createGroup(db, "u2");
    await expect(upload(db, storage as never, theirs.id)).rejects.toMatchObject({ status: 404 });
    expect(storage.keys()).toEqual([]);
    expect((await getGroup(db, "u2", theirs.id))!.members).toEqual([]);
  });

  it("does not report a trashed image as a duplicate", async () => {
    const { db, storage } = await setup();
    const first = await saveImageUpload({ db, userId: "u1", storage, file: file(PNG, "a.png") });
    await library(db, "u1").items.trash(first.id);
    const second = await saveImageUpload({ db, userId: "u1", storage, file: file(PNG, "b.png") });
    expect(second.exactDuplicates).toEqual([]);
  });
});
