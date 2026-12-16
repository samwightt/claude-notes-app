import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { describe, expect, it } from "vite-plus/test";
import {
  MAX_HEIC_PIXELS,
  MAX_INPUT_PIXELS,
  needsDisplayCopy,
  openImage,
  prepareImage,
} from "./decode";

const heic = async () =>
  new Uint8Array(await readFile(new URL("./fixtures/sample.heic", import.meta.url)));

describe("needsDisplayCopy", () => {
  it("is true only for HEIC and HEIF", () => {
    expect(needsDisplayCopy("image/heic")).toBe(true);
    expect(needsDisplayCopy("image/heif")).toBe(true);
    expect(needsDisplayCopy("image/png")).toBe(false);
    expect(needsDisplayCopy(null)).toBe(false);
    expect(needsDisplayCopy(undefined)).toBe(false);
  });
});

describe("openImage", () => {
  it("decodes HEIC pixels", async () => {
    const image = await openImage(await heic(), "image/heic");
    const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([64, 32]);
    expect([data[0], data[1], data[2]]).toEqual([20, 60, 220]);
  });

  it("opens ordinary formats through sharp and applies EXIF orientation", async () => {
    const png = await sharp({
      create: { width: 20, height: 10, channels: 3, background: "#fff" },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const meta = await (
      await openImage(new Uint8Array(png), "image/jpeg")
    )
      .png()
      .toBuffer()
      .then((b) => sharp(b).metadata());
    expect([meta.width, meta.height]).toEqual([10, 20]);
  });

  it("rejects bytes that are not HEIC", async () => {
    await expect(openImage(new Uint8Array([1, 2, 3, 4]), "image/heic")).rejects.toThrow(/./);
  });
});

describe("prepareImage", () => {
  it("decodes once and hands out fresh pipelines", async () => {
    const open = await prepareImage(await heic(), "image/heic");
    const a = await open().png().toBuffer();
    const b = await open().resize(8, 8).png().toBuffer();
    expect((await sharp(a).metadata()).width).toBe(64);
    expect((await sharp(b).metadata()).width).toBe(8);
  });

  it("refuses a HEIC above the pixel limit", async () => {
    await expect(prepareImage(await heic(), "image/heic", 1000)).rejects.toThrow(/too many pixels/);
  });

  it("keeps the HEIC limit below the general input limit", () => {
    expect(MAX_HEIC_PIXELS).toBeLessThan(MAX_INPUT_PIXELS);
  });
});
