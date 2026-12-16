import * as v from "valibot";
import { describe, expect, it } from "vite-plus/test";
import {
  captureKey,
  completePair,
  effectiveKeys,
  findConflict,
  keyLabel,
  shortcutSchema,
  type KnownAction,
} from "./overrides";

const actions: KnownAction[] = [
  { id: "detail.newer", label: "Newer image", keys: ["ArrowLeft", "h"], layer: "page" },
  { id: "detail.back", label: "Back", keys: ["Escape"], layer: "page" },
  { id: "filmstrip.next", label: "Next", keys: ["ArrowRight", "l"], layer: "form" },
];

const key = (init: Partial<KeyboardEvent>) =>
  ({
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
    ...init,
  }) as KeyboardEvent;

describe("shortcut overrides", () => {
  it("completes an arrow or vim key with its partner", () => {
    expect(completePair(["ArrowLeft"])).toEqual(["ArrowLeft", "h"]);
    expect(completePair(["j"])).toEqual(["j", "ArrowDown"]);
    expect(completePair(["ArrowUp", "k"])).toEqual(["ArrowUp", "k"]);
    expect(completePair(["x"])).toEqual(["x"]);
  });

  it("prefers an override over the default keys", () => {
    expect(effectiveKeys(actions[0], {})).toEqual(["ArrowLeft", "h"]);
    expect(effectiveKeys(actions[0], { "detail.newer": ["n"] })).toEqual(["n"]);
  });

  it("finds a conflict within the same layer using effective keys", () => {
    expect(findConflict(actions, {}, "detail.back", ["h"])?.id).toBe("detail.newer");
    expect(findConflict(actions, { "detail.newer": ["n"] }, "detail.back", ["h"])).toBeNull();
    expect(findConflict(actions, { "detail.newer": ["n"] }, "detail.back", ["n"])?.id).toBe(
      "detail.newer",
    );
  });

  it("ignores other layers, the action itself and unknown actions", () => {
    expect(findConflict(actions, {}, "detail.back", ["l"])).toBeNull();
    expect(findConflict(actions, {}, "detail.back", ["Escape"])).toBeNull();
    expect(findConflict(actions, {}, "missing", ["h"])).toBeNull();
  });

  it("captures plain keys and ignores modifiers and chords", () => {
    expect(captureKey(key({ key: "A", shiftKey: true }))).toBe("A");
    expect(captureKey(key({ key: "G" }))).toBe("g");
    expect(captureKey(key({ key: "ArrowLeft" }))).toBe("ArrowLeft");
    expect(captureKey(key({ key: "Shift", shiftKey: true }))).toBeNull();
    expect(captureKey(key({ key: "k", ctrlKey: true }))).toBeNull();
  });

  it("labels arrow keys", () => {
    expect(keyLabel("ArrowLeft")).toBe("Left arrow");
    expect(keyLabel("h")).toBe("h");
    expect(keyLabel(" ")).toBe("Space");
  });

  it("validates the stored shape", () => {
    expect(v.is(shortcutSchema, { actionId: "detail.newer", keys: ["n"] })).toBe(true);
    expect(v.is(shortcutSchema, { actionId: "detail.newer", keys: [] })).toBe(true);
    expect(v.is(shortcutSchema, { actionId: "Bad Id", keys: ["n"] })).toBe(false);
    expect(v.is(shortcutSchema, { actionId: "a.b", keys: ["1", "2", "3", "4", "5"] })).toBe(false);
    expect(v.is(shortcutSchema, { actionId: "a.b", keys: [""] })).toBe(false);
    expect(v.is(shortcutSchema, { actionId: "a.b", keys: ["a", "a"] })).toBe(false);
  });
});
