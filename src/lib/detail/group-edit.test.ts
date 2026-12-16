import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { moveMember, moveTarget, nextSelection, removeMember, ungroup } from "./group-edit";

const ids = ["a", "b", "c"];

describe("moveTarget", () => {
  it("gives the position one step earlier or later", () => {
    expect(moveTarget(ids, "b", -1)).toBe(0);
    expect(moveTarget(ids, "b", 1)).toBe(2);
  });

  it("is null at the ends and for unknown images", () => {
    expect(moveTarget(ids, "a", -1)).toBeNull();
    expect(moveTarget(ids, "c", 1)).toBeNull();
    expect(moveTarget(ids, "z", 1)).toBeNull();
  });
});

describe("nextSelection", () => {
  it("steps and stops at the ends", () => {
    expect(nextSelection(ids, "a", 1)).toBe("b");
    expect(nextSelection(ids, "c", 1)).toBe("c");
    expect(nextSelection(ids, "a", -1)).toBe("a");
  });

  it("starts at the first or last image when nothing is selected", () => {
    expect(nextSelection(ids, null, 1)).toBe("a");
    expect(nextSelection(ids, null, -1)).toBe("c");
    expect(nextSelection([], null, 1)).toBeNull();
  });
});

describe("group requests", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the new position, the removal and the ungroup to the group API", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await moveMember("i1", 2)).toBe(true);
    expect(await removeMember("i1")).toBe(true);
    expect(await ungroup("g1")).toBe(true);
    expect(fetchMock.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ["/api/group-members/i1", "PATCH"],
      ["/api/group-members/i1", "DELETE"],
      ["/api/groups/g1", "DELETE"],
    ]);
    expect(fetchMock.mock.calls[0][1]?.body).toBe(JSON.stringify({ position: 2 }));
  });

  it("reports failures and network errors as false", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => new Response("no", { status: 409 })),
    );
    expect(await moveMember("i1", 0)).toBe(false);
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => Promise.reject(new Error("down"))),
    );
    expect(await ungroup("g1")).toBe(false);
  });
});
