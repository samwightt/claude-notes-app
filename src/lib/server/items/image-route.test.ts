import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const serveItemImage = vi.fn<(...args: unknown[]) => Promise<Response | null>>();
const storage = { name: "storage" };
const db = { name: "db" };

vi.mock("../db", () => ({ db }));
vi.mock("../storage", () => ({ getStorage: () => storage }));
vi.mock("./serve", () => ({ serveItemImage }));

const { itemImageRoute } = await import("./image-route");
const call = (route: ReturnType<typeof itemImageRoute>, user: unknown) =>
  route({ params: { id: "abc" }, locals: { user } as App.Locals });

describe("itemImageRoute", () => {
  beforeEach(() => serveItemImage.mockReset());

  it("rejects an unauthenticated request before serving anything", async () => {
    await expect(call(itemImageRoute("original"), null)).rejects.toMatchObject({ status: 401 });
    expect(serveItemImage).not.toHaveBeenCalled();
  });

  it("serves the requested variant for the signed-in user", async () => {
    const response = new Response("img");
    serveItemImage.mockResolvedValue(response);
    expect(await call(itemImageRoute("display"), { id: "u" })).toBe(response);
    expect(serveItemImage).toHaveBeenCalledWith({ db, storage }, "u", "abc", "display");
  });

  it("answers 404, with the given message when there is one", async () => {
    serveItemImage.mockResolvedValue(null);
    await expect(call(itemImageRoute("original"), { id: "u" })).rejects.toMatchObject({
      status: 404,
    });
    await expect(call(itemImageRoute("thumbnail", "Nope"), { id: "u" })).rejects.toMatchObject({
      status: 404,
      body: { message: "Nope" },
    });
  });
});
