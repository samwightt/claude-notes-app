import { describe, expect, it } from "vite-plus/test";
import sharp from "sharp";
import { eq } from "drizzle-orm";
import { items } from "../db/schema";
import { createTestDb, createTestUser, imageFile } from "../db/test-helpers";
import { createMemoryStorage } from "../storage/test-helpers";
import { thumbnailKey } from "../storage/keys";
import { backfillDimensions } from "./backfill-dimensions";

async function setup() {
  const db = await createTestDb();
  await createTestUser(db, "u1");
  const storage = createMemoryStorage();
  async function add(values: Partial<typeof items.$inferInsert> = {}) {
    const [item] = await db
      .insert(items)
      .values({
        userId: "u1",
        kind: "image",
        ...imageFile(`k/${crypto.randomUUID()}`),
        thumbnailSizeBytes: 1,
        ...values,
      })
      .returning();
    return item;
  }
  const png = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 3, background: "#888" } })
      .png()
      .toBuffer();
  const row = async (id: string) => (await db.select().from(items).where(eq(items.id, id)))[0];
  return { db, storage, add, png, row };
}

describe("backfillDimensions", () => {
  it("reads dimensions from the stored thumbnail and leaves measured items alone", async () => {
    const { db, storage, add, png, row } = await setup();
    const unmeasured = await add();
    const measured = await add({ width: 10, height: 20 });
    await storage.put(thumbnailKey(unmeasured.storageKey!), await png(300, 200), "image/png");
    await storage.put(thumbnailKey(measured.storageKey!), await png(50, 50), "image/png");
    expect(await backfillDimensions({ db, storage })).toBe(1);
    expect(await row(unmeasured.id)).toMatchObject({ width: 300, height: 200 });
    expect(await row(measured.id)).toMatchObject({ width: 10, height: 20 });
  });

  it("skips items without a stored thumbnail and non-images", async () => {
    const { db, storage, add, row } = await setup();
    const missing = await add();
    const note = await add({ kind: "note", storageKey: null, mimeType: null });
    expect(await backfillDimensions({ db, storage })).toBe(0);
    expect((await row(missing.id)).width).toBeNull();
    expect((await row(note.id)).width).toBeNull();
  });

  it("marks an unreadable thumbnail as measured so it is not retried", async () => {
    const { db, storage, add, row } = await setup();
    const broken = await add();
    await storage.put(thumbnailKey(broken.storageKey!), new Uint8Array([1, 2, 3]), "image/webp");
    expect(await backfillDimensions({ db, storage })).toBe(1);
    expect(await row(broken.id)).toMatchObject({ width: 0, height: 0 });
    expect(await backfillDimensions({ db, storage })).toBe(0);
  });

  it("works through a limited batch at a time", async () => {
    const { db, storage, add, png } = await setup();
    for (let index = 0; index < 3; index++) {
      const item = await add();
      await storage.put(thumbnailKey(item.storageKey!), await png(4, 3), "image/png");
    }
    expect(await backfillDimensions({ db, storage, limit: 2 })).toBe(2);
    expect(await backfillDimensions({ db, storage, limit: 2 })).toBe(1);
  });
});
