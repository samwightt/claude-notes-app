import { describe, expect, it, vi } from "vite-plus/test";

const findDuplicates = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const db = { name: "db" };

vi.mock("../../../../../lib/server/db", () => ({ db }));
vi.mock("../../../../../lib/server/images/duplicates", () => ({ findDuplicates }));

const { GET } = await import("./+server");
const ID = "6f1c1c1e-3f3a-4a3b-9a55-0a8d8f7a1b11";
const call = (user: unknown, id: string) => GET({ params: { id }, locals: { user } } as never);

describe("GET /api/items/[id]/duplicates", () => {
  it("rejects signed-out requests", async () => {
    await expect(call(null, ID)).rejects.toMatchObject({ status: 401 });
  });

  it("404s on ids that are not UUIDs", async () => {
    await expect(call({ id: "u" }, "nope")).rejects.toMatchObject({ status: 404 });
    expect(findDuplicates).not.toHaveBeenCalled();
  });

  it("returns the exact and near matches", async () => {
    findDuplicates.mockResolvedValue({ exact: ["a"], near: [{ id: "b", distance: 3 }] });
    const response = await call({ id: "u" }, ID);
    expect(await response.json()).toEqual({ exact: ["a"], near: [{ id: "b", distance: 3 }] });
    expect(findDuplicates).toHaveBeenCalledWith(db, ID, { scope: expect.anything() });
  });
});
