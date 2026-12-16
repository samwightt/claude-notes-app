import { describe, expect, it, vi } from "vite-plus/test";
import { swipe, swipeDirection } from "./swipe";

function gesture(
  node: HTMLElement,
  from: [number, number],
  to: [number, number],
  pointerType = "touch",
) {
  const init = { pointerId: 1, pointerType, bubbles: true };
  node.dispatchEvent(
    new PointerEvent("pointerdown", { ...init, clientX: from[0], clientY: from[1] }),
  );
  node.dispatchEvent(new PointerEvent("pointerup", { ...init, clientX: to[0], clientY: to[1] }));
}

describe("swipeDirection", () => {
  it("needs a long, mostly horizontal drag", () => {
    expect(swipeDirection(-80, 5)).toBe("left");
    expect(swipeDirection(80, -5)).toBe("right");
    expect(swipeDirection(20, 0)).toBeNull();
    expect(swipeDirection(60, 60)).toBeNull();
  });
});

describe("swipe action", () => {
  it("calls onleft and onright for touch swipes", () => {
    const node = document.createElement("div");
    const onleft = vi.fn<() => void>();
    const onright = vi.fn<() => void>();
    swipe(node, { onleft, onright });
    gesture(node, [200, 100], [100, 100]);
    expect(onleft).toHaveBeenCalledOnce();
    gesture(node, [100, 100], [200, 100]);
    expect(onright).toHaveBeenCalledOnce();
  });

  it("ignores mouse drags and short moves", () => {
    const node = document.createElement("div");
    const onleft = vi.fn<() => void>();
    swipe(node, { onleft });
    gesture(node, [200, 100], [100, 100], "mouse");
    gesture(node, [200, 100], [180, 100]);
    expect(onleft).not.toHaveBeenCalled();
  });

  it("uses updated handlers and stops after destroy", () => {
    const node = document.createElement("div");
    const first = vi.fn<() => void>();
    const second = vi.fn<() => void>();
    const action = swipe(node, { onleft: first });
    action.update({ onleft: second });
    gesture(node, [200, 100], [100, 100]);
    expect(second).toHaveBeenCalledOnce();
    action.destroy();
    gesture(node, [200, 100], [100, 100]);
    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
  });
});
