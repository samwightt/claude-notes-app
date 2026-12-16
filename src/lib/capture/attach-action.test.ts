import { describe, expect, it, vi } from "vite-plus/test";
import { attachAction } from "./attach-action.js";

describe("attachAction", () => {
  it("runs the action on the element and destroys it on cleanup", () => {
    const destroy = vi.fn<() => void>();
    const action = vi.fn<(el: HTMLElement) => { destroy: () => void }>(() => ({ destroy }));
    const element = {} as HTMLElement;
    const cleanup = attachAction(action)(element) as () => void;
    expect(action).toHaveBeenCalledWith(element);
    cleanup();
    expect(destroy).toHaveBeenCalledOnce();
  });

  it("tolerates actions that return nothing", () => {
    const cleanup = attachAction(() => {})({} as HTMLElement) as () => void;
    expect(() => cleanup()).not.toThrow();
  });
});
