import { describe, expect, it } from "vite-plus/test";
import { items, tags } from "./schema";
import { createTestDb } from "./test-helpers";

describe("schema", () => {
  it("stores notes", async () => {
    const db = await createTestDb();
    const [row] = await db.insert(items).values({ kind: "note", body: "hello" }).returning();
    expect(row.body).toBe("hello");
    expect(row.createdAt).toBeInstanceOf(Date);
  });

  it("rejects duplicate tag names", async () => {
    const db = await createTestDb();
    await db.insert(tags).values({ name: "memes" });
    await expect(db.insert(tags).values({ name: "memes" })).rejects.toMatchObject({
      cause: { message: expect.stringContaining("duplicate key") },
    });
  });
});
