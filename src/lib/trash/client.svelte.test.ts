import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({ invalidateAll: vi.fn<() => Promise<void>>() }));
vi.mock("$app/navigation", () => ({ invalidateAll: mocks.invalidateAll }));

const { toasts } = await import("#lib/toast/toasts.svelte.js");
const { setTrashed } = await import("./client.js");

describe("setTrashed", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    toasts.items = [];
    mocks.invalidateAll.mockReset().mockResolvedValue();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("posts to the trash route, announces it and refreshes the page data", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    expect(await setTrashed("abc", true)).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("/items/abc/trash", { method: "POST" });
    expect(toasts.items.map((t) => t.message)).toEqual(["Moved to trash"]);
    expect(mocks.invalidateAll).toHaveBeenCalledOnce();
  });

  it("posts to the restore route", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    expect(await setTrashed("abc", false)).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("/items/abc/restore", { method: "POST" });
    expect(toasts.items.map((t) => t.message)).toEqual(["Restored"]);
  });

  it("shows an error and leaves the page alone when the request fails", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 409 }));
    expect(await setTrashed("abc", true)).toBe(false);
    expect(toasts.items).toMatchObject([{ kind: "error" }]);
    expect(mocks.invalidateAll).not.toHaveBeenCalled();
  });
});
