import { describe, expect, it } from "vite-plus/test";
import { formatBytes, formatCamera, formatLocation, resolveDate } from "./metadata";

const captured = new Date("2024-05-01T10:00:00Z");
const file = new Date("2023-01-01T00:00:00Z");
const uploaded = new Date("2026-12-01T00:00:00Z");

describe("resolveDate", () => {
  it("prefers the EXIF capture date", () => {
    expect(
      resolveDate({ capturedAt: captured, fileLastModified: file, createdAt: uploaded }),
    ).toEqual({ date: captured, source: "captured" });
  });

  it("falls back to the file date, then the upload date", () => {
    expect(resolveDate({ capturedAt: null, fileLastModified: file, createdAt: uploaded })).toEqual({
      date: file,
      source: "file",
    });
    expect(resolveDate({ capturedAt: null, fileLastModified: null, createdAt: uploaded })).toEqual({
      date: uploaded,
      source: "uploaded",
    });
  });
});

describe("formatCamera", () => {
  it("joins make and model without repeating the make", () => {
    expect(formatCamera("Apple", "iPhone 15")).toBe("Apple iPhone 15");
    expect(formatCamera("Canon", "Canon EOS R5")).toBe("Canon EOS R5");
  });

  it("handles a missing make or model", () => {
    expect(formatCamera("Apple", null)).toBe("Apple");
    expect(formatCamera(null, "X100")).toBe("X100");
    expect(formatCamera(null, null)).toBeNull();
  });
});

describe("formatLocation", () => {
  it("formats hemispheres", () => {
    expect(formatLocation(51.5, -0.12)).toBe("51.50000° N, 0.12000° W");
    expect(formatLocation(-33.9, 151.2)).toBe("33.90000° S, 151.20000° E");
  });

  it("is null unless both coordinates exist", () => {
    expect(formatLocation(null, 1)).toBeNull();
    expect(formatLocation(1, null)).toBeNull();
  });
});

describe("formatBytes", () => {
  it("scales units", () => {
    expect(formatBytes(null)).toBeNull();
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(formatBytes(300 * 1024 * 1024)).toBe("300 MB");
  });
});
