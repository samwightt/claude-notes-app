import { describe, expect, it } from "vite-plus/test";
import { displayKey, linkFaviconKey, linkImageKey, storageKeysOf, thumbnailKey } from "./keys";

describe("storage keys", () => {
  it("derives image copies from the original key", () => {
    expect(thumbnailKey("originals/a")).toBe("originals/a.thumb.webp");
    expect(displayKey("originals/a")).toBe("originals/a.display.webp");
  });

  it("keeps a link's fetched files under its own prefix", () => {
    expect(linkImageKey("abc")).toBe("links/abc/image.webp");
    expect(linkFaviconKey("abc")).toBe("links/abc/favicon.webp");
  });

  it("lists every object an item owns", () => {
    const none = { storageKey: null, imageKey: null, faviconKey: null };
    expect(storageKeysOf(none)).toEqual([]);
    expect(storageKeysOf({ ...none, storageKey: "o/a" })).toEqual([
      "o/a",
      "o/a.thumb.webp",
      "o/a.display.webp",
    ]);
    expect(
      storageKeysOf({
        ...none,
        imageKey: "links/x/image.webp",
        faviconKey: "links/x/favicon.webp",
      }),
    ).toEqual(["links/x/image.webp", "links/x/favicon.webp"]);
  });
});
