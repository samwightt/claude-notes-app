import * as v from "valibot";
import { describe, expect, it } from "vite-plus/test";
import { isCatalogAction, onlyCatalogShortcuts, shortcutSchema } from "./shortcut-schema";

describe("shortcut schema", () => {
  it("validates the stored shape", () => {
    expect(v.is(shortcutSchema, { actionId: "detail.newer", keys: ["n"] })).toBe(true);
    expect(v.is(shortcutSchema, { actionId: "detail.newer", keys: [] })).toBe(true);
    expect(v.is(shortcutSchema, { actionId: "Bad Id", keys: ["n"] })).toBe(false);
    expect(v.is(shortcutSchema, { actionId: "detail.back", keys: ["1", "2", "3", "4", "5"] })).toBe(
      false,
    );
    expect(v.is(shortcutSchema, { actionId: "detail.back", keys: [""] })).toBe(false);
    expect(v.is(shortcutSchema, { actionId: "detail.back", keys: ["a", "a"] })).toBe(false);
  });

  it("only accepts action ids from the catalog", () => {
    expect(v.is(shortcutSchema, { actionId: "made.up-action", keys: ["n"] })).toBe(false);
    expect(isCatalogAction("detail.newer")).toBe(true);
    expect(isCatalogAction("made.up-action")).toBe(false);
  });

  it("drops stored overrides whose action no longer exists", () => {
    expect(onlyCatalogShortcuts({ "detail.newer": ["n"], "removed.action": ["x"] })).toEqual({
      "detail.newer": ["n"],
    });
  });
});
