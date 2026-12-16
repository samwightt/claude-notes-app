import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createToasts } from "./toasts.svelte.js";

afterEach(() => vi.useRealTimers());

describe("toasts", () => {
  it("adds and dismisses toasts", () => {
    const toasts = createToasts();
    const id = toasts.error("Nope");
    expect(toasts.items).toEqual([{ id, message: "Nope", kind: "error" }]);
    toasts.dismiss(id);
    expect(toasts.items).toEqual([]);
  });

  it("hides success toasts after a delay but keeps errors", () => {
    vi.useFakeTimers();
    const toasts = createToasts(1000);
    toasts.success("Saved");
    toasts.error("Failed");
    vi.advanceTimersByTime(1000);
    expect(toasts.items.map((t) => t.message)).toEqual(["Failed"]);
  });

  it("runs a toast action once and dismisses the toast", () => {
    const toasts = createToasts();
    const run = vi.fn<() => void>();
    const id = toasts.success("Moved", { action: { label: "Undo", run } });
    expect(toasts.undoable?.id).toBe(id);
    toasts.runAction(id);
    toasts.runAction(id);
    expect(run).toHaveBeenCalledOnce();
    expect(toasts.items).toEqual([]);
    expect(toasts.undoable).toBeUndefined();
  });

  it("keeps a toast for a custom time", () => {
    vi.useFakeTimers();
    const toasts = createToasts(1000);
    toasts.success("Moved", { hideAfter: 8000 });
    vi.advanceTimersByTime(7999);
    expect(toasts.items).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toasts.items).toEqual([]);
  });
});
