import { describe, expect, it } from "vite-plus/test";
import { createSelection } from "./selection.svelte.js";

describe("selection", () => {
  it("toggles ids in and out and keeps the order they were chosen in", () => {
    const selection = createSelection();
    selection.toggle("a");
    selection.toggle("b");
    selection.toggle("c");
    selection.toggle("b");
    expect(selection.ids).toEqual(["a", "c"]);
    expect(selection.size).toBe(2);
    expect(selection.has("a")).toBe(true);
    expect(selection.has("b")).toBe(false);
  });

  it("adds without toggling and clears", () => {
    const selection = createSelection();
    selection.add("a");
    selection.add("a");
    expect(selection.size).toBe(1);
    selection.clear();
    expect(selection.size).toBe(0);
  });

  it("drops ids that are no longer on the page", () => {
    const selection = createSelection();
    for (const id of ["a", "b", "c"]) selection.add(id);
    selection.retain(["b", "c", "d"]);
    expect(selection.ids).toEqual(["b", "c"]);
  });
});
