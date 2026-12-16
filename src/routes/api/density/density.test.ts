import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createTestDb, createTestUser } from "../../../lib/server/db/test-helpers";

const testDb = vi.hoisted(() => ({ current: undefined as unknown }));

vi.mock("../../../lib/server/db", () => ({
  db: new Proxy(
    {},
    { get: (_, prop) => (testDb.current as Record<string | symbol, unknown>)[prop] },
  ),
}));

const { PUT } = await import("./+server");
const { library } = await import("../../../lib/server/library");
const { load } = await import("../../+page.server");

let db: Awaited<ReturnType<typeof createTestDb>>;

beforeEach(async () => {
  db = await createTestDb();
  await createTestUser(db, "alice");
  await createTestUser(db, "bob");
  testDb.current = db;
});

const put = (user: unknown, body: unknown) =>
  PUT({
    locals: { user },
    request: new Request("http://localhost/", { method: "PUT", body: JSON.stringify(body) }),
  } as never);

const boardDensity = async (id: string) =>
  (
    (await load({ locals: { user: { id } }, url: new URL("http://localhost/") } as never)) as {
      density: string;
    }
  ).density;

describe("PUT /api/density", () => {
  it("stores the density for the signed-in user only and the board loads it", async () => {
    const response = await put({ id: "alice" }, { density: "large" });
    expect(await response.json()).toEqual({ density: "large" });
    expect(await library(db, "alice").settings.getDensity()).toBe("large");
    expect(await library(db, "bob").settings.getDensity()).toBe("comfortable");
    expect(await boardDensity("alice")).toBe("large");
    expect(await boardDensity("bob")).toBe("comfortable");
  });

  it("rejects unauthenticated requests and invalid values", async () => {
    await expect(put(null, { density: "large" })).rejects.toMatchObject({ status: 401 });
    await expect(put({ id: "alice" }, { density: "huge" })).rejects.toMatchObject({
      status: 400,
    });
    await expect(put({ id: "alice" }, null)).rejects.toMatchObject({ status: 400 });
    expect(await library(db, "alice").settings.getDensity()).toBe("comfortable");
  });
});
