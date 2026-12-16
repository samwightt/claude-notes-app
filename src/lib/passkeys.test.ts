import { describe, expect, it } from "vite-plus/test";
import { describePasskey, formatCreated, requireData } from "./passkeys";

describe("describePasskey", () => {
  it("names synced and device-bound passkeys and their backup state", () => {
    expect(
      describePasskey({
        id: "a",
        name: null,
        createdAt: null,
        deviceType: "multiDevice",
        backedUp: true,
      }),
    ).toBe("Synced passkey, backed up");
    expect(
      describePasskey({
        id: "a",
        name: null,
        createdAt: null,
        deviceType: "singleDevice",
        backedUp: false,
      }),
    ).toBe("Device-bound passkey, not backed up");
  });
});

describe("formatCreated", () => {
  it("formats a date and handles a missing one", () => {
    expect(formatCreated("2026-12-16T07:00:00.000Z")).toBe("Dec 16, 2026");
    expect(formatCreated(null)).toBe("Unknown date");
  });
});

describe("requireData", () => {
  it("passes through results with data or an error", () => {
    expect(requireData({ data: { id: "a" } }, "Failed")).toEqual({ data: { id: "a" } });
    expect(requireData({ error: { message: "No" } }, "Failed")).toEqual({
      error: { message: "No" },
    });
  });

  it("turns an empty result into an error", () => {
    expect(requireData(null, "Failed")).toEqual({ error: { message: "Failed" } });
    expect(requireData({ data: null, error: null }, "Failed")).toEqual({
      error: { message: "Failed" },
    });
  });
});
