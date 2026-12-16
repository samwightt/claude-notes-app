import { describe, expect, it } from "vite-plus/test";
import { displayKey, linkFaviconKey, linkImageKey, thumbnailKey } from "./keys";

describe("storage keys", () => {
  it("derives image copies from the original key", () => {
    expect(thumbnailKey("originals/a")).toBe("originals/a.thumb.webp");
    expect(displayKey("originals/a")).toBe("originals/a.display.webp");
  });

  it("keeps a link's fetched files under its own prefix", () => {
    expect(linkImageKey("abc")).toBe("links/abc/image.webp");
    expect(linkFaviconKey("abc")).toBe("links/abc/favicon.webp");
  });
});
