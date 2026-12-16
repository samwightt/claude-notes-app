import { describe, expect, it } from "vite-plus/test";
import { isFailureEvent, itemEventKinds, itemEventLabels, sourceLabel } from "./item-events";

describe("item events", () => {
  it("labels every kind", () => {
    for (const kind of itemEventKinds) expect(itemEventLabels[kind]).toBeTruthy();
  });

  it("flags failures and names sources", () => {
    expect(isFailureEvent("ocr_failed")).toBe(true);
    expect(isFailureEvent("ocr_done")).toBe(false);
    expect(sourceLabel("user")).toBe("You");
    expect(sourceLabel("recognize-text")).toBe("recognize-text");
  });
});
