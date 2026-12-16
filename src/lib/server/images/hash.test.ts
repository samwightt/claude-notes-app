import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vite-plus/test";
import { differenceHash, hammingDistance, sha256Hex } from "./hash";
import { renderCircles, renderStripes, resizedJpegCopy } from "./test-images";

describe("sha256Hex", () => {
  it("hashes bytes", () => {
    expect(sha256Hex(new TextEncoder().encode("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("hammingDistance", () => {
  it("counts differing bits", () => {
    expect(hammingDistance("0000000000000000", "0000000000000000")).toBe(0);
    expect(hammingDistance("0000000000000000", "0000000000000007")).toBe(3);
    expect(hammingDistance("ffffffffffffffff", "0000000000000000")).toBe(64);
  });
});

describe("differenceHash", () => {
  it("is a 64-bit hex string and is stable", async () => {
    const image = await renderCircles();
    const hash = await differenceHash(image);
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
    expect(await differenceHash(image)).toBe(hash);
  });

  it("keeps a resized, re-encoded copy close and an unrelated image far", async () => {
    const original = await renderCircles();
    const copy = await resizedJpegCopy(original);
    const unrelated = await renderStripes();
    const base = await differenceHash(original);
    expect(hammingDistance(base, await differenceHash(copy))).toBeLessThanOrEqual(6);
    expect(hammingDistance(base, await differenceHash(unrelated))).toBeGreaterThan(10);
  });

  it("hashes HEIC images", async () => {
    const heic = new Uint8Array(await readFile(new URL("./fixtures/sample.heic", import.meta.url)));
    expect(await differenceHash(heic, "image/heic")).toMatch(/^[0-9a-f]{16}$/);
  });

  it("rejects bytes that are not an image", async () => {
    await expect(differenceHash(new Uint8Array([1, 2, 3]))).rejects.toThrow(/./);
  });
});
