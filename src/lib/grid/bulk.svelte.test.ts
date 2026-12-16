import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({ invalidateAll: vi.fn<() => Promise<void>>() }));
vi.mock("$app/navigation", () => ({ invalidateAll: mocks.invalidateAll }));

const { toasts } = await import("#lib/toast/toasts.svelte.js");
const { groupImages, tagMany, trashMany } = await import("./bulk.js");

const ok = () => new Response(null, { status: 204 });
const json = (body: unknown) => Response.json(body);

describe("bulk actions", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    toasts.items = [];
    mocks.invalidateAll.mockReset().mockResolvedValue();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("trashes every item, announces the count once and offers one Undo that restores them all", async () => {
    fetchMock.mockResolvedValue(ok());
    expect(await trashMany(["a", "b"])).toBe(true);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/items/a/trash", "/items/b/trash"]);
    expect(toasts.items.map((t) => t.message)).toEqual(["Moved 2 items to trash"]);
    expect(mocks.invalidateAll).toHaveBeenCalledOnce();

    fetchMock.mockClear();
    toasts.items[0].action!.run();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/items/a/restore",
      "/items/b/restore",
    ]);
  });

  it("reports the items that could not be moved and only undoes the ones that moved", async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).includes("/b/") ? new Response(null, { status: 404 }) : ok(),
    );
    await trashMany(["a", "b"]);
    expect(toasts.items.map((t) => t.message)).toEqual([
      "Could not move 1 item to the trash",
      "Moved 1 item to trash",
    ]);
  });

  it("returns false and shows only the error when nothing could be moved", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await trashMany(["a"])).toBe(false);
    expect(toasts.items.map((t) => t.message)).toEqual(["Could not move 1 item to the trash"]);
  });

  it("tags the ids with one request and announces how many were tagged", async () => {
    fetchMock.mockResolvedValue(json({ tagged: 2 }));
    expect(await tagMany(["a", "b"], "trip")).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("/api/items/tags", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids: ["a", "b"], name: "trip" }),
    });
    expect(toasts.items.map((t) => t.message)).toEqual(["Tagged 2 items “trip”"]);
  });

  it("says so when tagging fails", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 400 }));
    expect(await tagMany(["a"], "trip")).toBe(false);
    expect(toasts.items.map((t) => t.message)).toEqual(["Could not add the tag"]);
  });

  it("groups images by appending each to the group the previous call returned", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ groupId: "g1" }))
      .mockResolvedValueOnce(json({ groupId: "g1" }));
    expect(await groupImages(["a", "b", "c"])).toBe(true);
    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(bodies).toEqual([
      { targetId: "a", imageId: "b" },
      { targetId: "g1", imageId: "c" },
    ]);
    expect(toasts.items.map((t) => t.message)).toEqual(["Grouped 3 images"]);
  });

  it("stops and refreshes when a group request fails", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 409 }));
    expect(await groupImages(["a", "b", "c"])).toBe(false);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(toasts.items.map((t) => t.message)).toEqual(["Could not group the images"]);
    expect(mocks.invalidateAll).toHaveBeenCalledOnce();
  });
});
