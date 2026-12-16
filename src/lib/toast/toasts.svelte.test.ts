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
});
