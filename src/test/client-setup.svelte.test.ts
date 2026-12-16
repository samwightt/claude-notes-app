import { describe, expect, it } from "vite-plus/test";
import { commands } from "vite-plus/test/browser";

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`failed to load ${src}`));
    image.src = src;
  });
}

describe("client test setup", () => {
  it("serves item images without reaching the app server", async () => {
    const image = await loadImage("/items/abc/thumbnail");
    expect(image.naturalWidth).toBe(1);
    expect(await commands.takeUnexpectedRequests()).toEqual([]);
  });

  it("records other app requests so the run fails", async () => {
    await fetch("/api/anything").catch(() => undefined);
    await fetch("/items/abc", { method: "POST" }).catch(() => undefined);
    const seen: string[] = [];
    await expect
      .poll(async () => seen.push(...(await commands.takeUnexpectedRequests())) && seen, {
        interval: 20,
      })
      .toEqual(["GET /api/anything", "POST /items/abc"]);
  });
});
