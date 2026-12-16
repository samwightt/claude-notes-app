import { describe, expect, it, vi } from "vite-plus/test";
import { createTestUser } from "../../../../lib/server/db/test-helpers";

vi.mock("../../../../lib/server/db", async () => {
  const { createTestDb } = await import("../../../../lib/server/db/test-helpers");
  return { db: await createTestDb() };
});

const { db } = await import("../../../../lib/server/db");
const { library } = await import("../../../../lib/server/library");
const { PUT } = await import("./+server");

const put = (user: { id: string } | null, body: unknown) =>
  PUT({
    locals: { user },
    request: new Request("http://localhost/api/settings/board-view", {
      method: "PUT",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  } as never);

describe("PUT /api/settings/board-view", () => {
  it("saves the view for the signed-in user only", async () => {
    await createTestUser(db as never, "alice");
    await createTestUser(db as never, "bob");
    const response = await put({ id: "alice" }, { view: "table" });
    expect(response.status).toBe(204);
    expect(await library(db as never, "alice").settings.getBoardView()).toBe("table");
    expect(await library(db as never, "bob").settings.getBoardView()).toBe("grid");
  });

  it("rejects signed-out requests", async () => {
    await expect(put(null, { view: "table" })).rejects.toMatchObject({ status: 401 });
  });

  it("rejects an unknown view and malformed JSON", async () => {
    await expect(put({ id: "alice" }, { view: "list" })).rejects.toMatchObject({ status: 400 });
    await expect(put({ id: "alice" }, "not json")).rejects.toMatchObject({ status: 400 });
  });
});
