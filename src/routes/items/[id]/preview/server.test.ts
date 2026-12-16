import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const serveLinkImage = vi.fn<(...args: unknown[]) => Promise<Response | null>>();
const storage = { name: "storage" };
const db = { name: "db" };

vi.mock("../../../../lib/server/db", () => ({ db }));
vi.mock("../../../../lib/server/storage", () => ({ getStorage: () => storage }));
vi.mock("../../../../lib/server/items/serve", () => ({ serveLinkImage }));

const { GET } = await import("./+server");
const call = (user: unknown) => GET({ params: { id: "abc" }, locals: { user } } as never);

describe("GET /items/:id/preview", () => {
  beforeEach(() => serveLinkImage.mockReset());

  it("rejects unauthenticated requests", async () => {
    await expect(call(null)).rejects.toMatchObject({ status: 401 });
    expect(serveLinkImage).not.toHaveBeenCalled();
  });

  it("returns 404 when there is nothing to serve", async () => {
    serveLinkImage.mockResolvedValue(null);
    await expect(call({ id: "u" })).rejects.toMatchObject({ status: 404 });
  });

  it("returns the image for the signed-in user", async () => {
    const response = new Response("img");
    serveLinkImage.mockResolvedValue(response);
    expect(await call({ id: "u" })).toBe(response);
    expect(serveLinkImage).toHaveBeenCalledWith({ db, storage }, "u", "abc", "preview");
  });
});
