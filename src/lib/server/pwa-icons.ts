import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

export const ICON_FILES = [
  { name: "icon-192.png", size: 192 },
  { name: "icon-512.png", size: 512 },
  { name: "icon-maskable-512.png", size: 512 },
  { name: "apple-touch-icon.png", size: 180 },
] as const;

export async function generateIcons(svg: Uint8Array, outDir: string) {
  await mkdir(outDir, { recursive: true });
  for (const { name, size } of ICON_FILES) {
    const png = await sharp(svg, { density: 384 }).resize(size, size).png().toBuffer();
    await writeFile(join(outDir, name), png);
  }
  return ICON_FILES.map((icon) => icon.name);
}
