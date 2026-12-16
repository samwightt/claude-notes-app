import { describe, expect, it } from "vite-plus/test";
import { user } from "./db/schema";
import { createTestDb } from "./db/test-helpers";
import { getTheme, setTheme } from "./settings";

async function withUsers() {
  const db = await createTestDb();
  await db.insert(user).values([
    { id: "a", name: "A", email: "a@example.com" },
    { id: "b", name: "B", email: "b@example.com" },
  ]);
  return db;
}

describe("theme settings", () => {
  it("defaults to device", async () => {
    const db = await withUsers();
    expect(await getTheme(db, "a")).toBe("device");
  });

  it("stores the theme per user and updates it in place", async () => {
    const db = await withUsers();
    await setTheme(db, "a", "dark");
    await setTheme(db, "b", "light");
    await setTheme(db, "a", "light");
    expect(await getTheme(db, "a")).toBe("light");
    expect(await getTheme(db, "b")).toBe("light");
    await setTheme(db, "b", "device");
    expect(await getTheme(db, "a")).toBe("light");
    expect(await getTheme(db, "b")).toBe("device");
  });
});
