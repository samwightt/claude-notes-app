import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { generateIcons, ICON_FILES } from "./pwa-icons";

const svg = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#2b2d31"/></svg>',
);
let dir: string;

afterEach(() => rm(dir, { recursive: true, force: true }));

describe("generateIcons", () => {
  it("writes every icon at its size from one source", async () => {
    dir = await mkdtemp(join(tmpdir(), "icons-"));
    const written = await generateIcons(svg, join(dir, "out"));
    expect(written).toEqual(ICON_FILES.map((icon) => icon.name));
    for (const { name, size } of ICON_FILES) {
      const meta = await sharp(await readFile(join(dir, "out", name))).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(["png", size, size]);
    }
  });

  it("keeps icons opaque so iOS does not fill transparency with black", async () => {
    dir = await mkdtemp(join(tmpdir(), "icons-"));
    await generateIcons(svg, dir);
    const { data, info } = await sharp(await readFile(join(dir, "apple-touch-icon.png")))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([...data.subarray(0, info.channels)]).toEqual([43, 45, 49, 255]);
  });
});
