import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vite-plus/test";
import { emptyImageMetadata, extractImageMetadata } from "./exif";

const fixture = (name: string) => readFile(new URL(`./fixtures/${name}`, import.meta.url));

describe("extractImageMetadata", () => {
  it("reads date, location and device from a photo with EXIF", async () => {
    const metadata = await extractImageMetadata(await fixture("with-exif.jpg"));
    expect(metadata.capturedAt).toEqual(new Date("2023-07-14T18:30:05Z"));
    expect(metadata.latitude).toBeCloseTo(48.8584, 4);
    expect(metadata.longitude).toBeCloseTo(2.2945, 4);
    expect(metadata.cameraMake).toBe("Apple");
    expect(metadata.cameraModel).toBe("iPhone 15 Pro");
  });

  it("makes southern and western coordinates negative", async () => {
    const metadata = await extractImageMetadata(await fixture("south-west.jpg"));
    expect(metadata.latitude).toBeCloseTo(-33.8688, 4);
    expect(metadata.longitude).toBeCloseTo(-70.6693, 4);
  });

  it("returns empty fields for an image without EXIF", async () => {
    expect(await extractImageMetadata(await fixture("plain.jpg"))).toEqual(emptyImageMetadata);
  });

  it("keeps the fields that exist when others are missing", async () => {
    const metadata = await extractImageMetadata(await fixture("make-only.jpg"));
    expect(metadata).toEqual({ ...emptyImageMetadata, cameraMake: "Canon" });
  });

  it("returns empty fields for data that is not an image", async () => {
    expect(await extractImageMetadata(new TextEncoder().encode("not an image"))).toEqual(
      emptyImageMetadata,
    );
    expect(await extractImageMetadata(new Uint8Array())).toEqual(emptyImageMetadata);
  });

  it("reads camera details from a HEIC container", async () => {
    const metadata = await extractImageMetadata(await fixture("sample.heic"));
    expect(metadata).toEqual({
      ...emptyImageMetadata,
      cameraMake: "TestCam",
      cameraModel: "HEIC-1",
    });
  });
});
