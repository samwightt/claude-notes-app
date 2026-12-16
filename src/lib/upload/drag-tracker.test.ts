import { describe, expect, it } from "vite-plus/test";
import { createDragTracker } from "./drag-tracker.js";

describe("createDragTracker", () => {
  const child = {} as EventTarget;

  it("stays active until every nested enter has left", () => {
    const states: boolean[] = [];
    const tracker = createDragTracker((active) => states.push(active));
    tracker.enter();
    tracker.enter();
    tracker.leave(child);
    expect(states.at(-1)).toBe(true);
    tracker.leave(child);
    expect(states.at(-1)).toBe(false);
  });

  it("deactivates when the drag leaves the window", () => {
    const states: boolean[] = [];
    const tracker = createDragTracker((active) => states.push(active));
    tracker.enter();
    tracker.enter();
    tracker.leave(null);
    expect(states.at(-1)).toBe(false);
  });

  it("does not go negative and can be reset", () => {
    const states: boolean[] = [];
    const tracker = createDragTracker((active) => states.push(active));
    tracker.leave(child);
    tracker.enter();
    tracker.reset();
    tracker.enter();
    tracker.leave(child);
    expect(states.at(-1)).toBe(false);
  });
});
