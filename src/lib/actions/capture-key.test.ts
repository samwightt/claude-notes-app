import { describe, expect, it } from "vite-plus/test";
import { captureKey } from "./capture-key";

const key = (init: Partial<KeyboardEvent>) =>
  ({
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
    ...init,
  }) as KeyboardEvent;

describe("capture key", () => {
  it("captures plain keys and ignores modifiers and chords", () => {
    expect(captureKey(key({ key: "A", shiftKey: true }))).toBe("A");
    expect(captureKey(key({ key: "G" }))).toBe("g");
    expect(captureKey(key({ key: "ArrowLeft" }))).toBe("ArrowLeft");
    expect(captureKey(key({ key: "Shift", shiftKey: true }))).toBeNull();
    expect(captureKey(key({ key: "k", ctrlKey: true }))).toBeNull();
  });

  it("captures shift+arrow as its own key", () => {
    expect(captureKey(key({ key: "ArrowLeft", shiftKey: true }))).toBe("Shift+ArrowLeft");
  });

  it("ignores keys pressed during composition", () => {
    expect(captureKey(key({ key: "a", isComposing: true }))).toBeNull();
  });
});
