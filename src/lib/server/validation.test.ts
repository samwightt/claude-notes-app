import { describe, expect, it } from "vite-plus/test";
import { isUuid, parseLastModified } from "./validation";

describe("isUuid", () => {
  it("accepts uuids only", () => {
    expect(isUuid("2b5e8b89-809b-4f24-85c5-ca9827c213c3")).toBe(true);
    expect(isUuid("nope")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});

describe("parseLastModified", () => {
  it("accepts a positive timestamp as a number or a string", () => {
    expect(parseLastModified(1234)).toBe(1234);
    expect(parseLastModified("1234")).toBe(1234);
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["blank", "  "],
    ["not a number", "abc"],
    ["zero", 0],
    ["negative", -5],
    ["infinite", Infinity],
    ["beyond the date range", 1e17],
    ["a file", new File([], "x")],
  ])("ignores a %s value", (_name, value) => {
    expect(parseLastModified(value)).toBeNull();
  });
});
