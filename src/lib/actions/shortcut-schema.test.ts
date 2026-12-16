import * as v from "valibot";
import { describe, expect, it } from "vite-plus/test";
import { shortcutSchema } from "./shortcut-schema";

describe("shortcut schema", () => {
  it("validates the stored shape", () => {
    expect(v.is(shortcutSchema, { actionId: "detail.newer", keys: ["n"] })).toBe(true);
    expect(v.is(shortcutSchema, { actionId: "detail.newer", keys: [] })).toBe(true);
    expect(v.is(shortcutSchema, { actionId: "Bad Id", keys: ["n"] })).toBe(false);
    expect(v.is(shortcutSchema, { actionId: "a.b", keys: ["1", "2", "3", "4", "5"] })).toBe(false);
    expect(v.is(shortcutSchema, { actionId: "a.b", keys: [""] })).toBe(false);
    expect(v.is(shortcutSchema, { actionId: "a.b", keys: ["a", "a"] })).toBe(false);
  });
});
