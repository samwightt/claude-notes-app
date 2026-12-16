import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const serveItemImage = vi.fn<(...args: unknown[]) => Promise<Response | null>>();
const storage = { name: "storage" };
const db = { name: "db" };

vi.mock("../../../../lib/server/db", () => ({ db }));
vi.mock("../../../../lib/server/storage", () => ({ getStorage: () => storage }));
vi.mock("../../../../lib/server/items/serve", () => ({ serveItemImage }));

const { GET } = await import("./+server");
const call = (user: unknown) => GET({ params: { id: "abc" }, locals: { user } } as never);

describe("GET /items/:id/thumbnail", () => {
  beforeEach(() => serveItemImage.mockReset());

  it("rejects unauthenticated requests", async () => {
    await expect(call(null)).rejects.toMatchObject({ status: 401 });
    expect(serveItemImage).not.toHaveBeenCalled();
  });

  it("returns 404 when there is nothing to serve", async () => {
    serveItemImage.mockResolvedValue(null);
    await expect(call({ id: "u" })).rejects.toMatchObject({ status: 404 });
  });

  it("answers a missing thumbnail with a 404 body, so the UI can show a placeholder or the original", async () => {
    serveItemImage.mockResolvedValue(null);
    await expect(call({ id: "u" })).rejects.toMatchObject({
      status: 404,
      body: { message: "No thumbnail for this item" },
    });
  });

  it("returns the thumbnail image", async () => {
    const response = new Response("img");
    serveItemImage.mockResolvedValue(response);
    expect(await call({ id: "u" })).toBe(response);
    expect(serveItemImage).toHaveBeenCalledWith({ db, storage }, "u", "abc", "thumbnail");
  });
});
