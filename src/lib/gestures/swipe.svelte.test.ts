import type { Attachment } from "svelte/attachments";
import { describe, expect, it, vi } from "vite-plus/test";
import { swipe, swipeDirection } from "./swipe";

function attach(node: HTMLElement, attachment: Attachment<HTMLElement>) {
  return attachment(node) as () => void;
}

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

describe("swipe attachment", () => {
  it("calls onleft and onright for touch swipes", () => {
    const node = document.createElement("div");
    const onleft = vi.fn<() => void>();
    const onright = vi.fn<() => void>();
    attach(node, swipe({ onleft, onright }));
    gesture(node, [200, 100], [100, 100]);
    expect(onleft).toHaveBeenCalledOnce();
    gesture(node, [100, 100], [200, 100]);
    expect(onright).toHaveBeenCalledOnce();
  });

  it("ignores mouse drags and short moves", () => {
    const node = document.createElement("div");
    const onleft = vi.fn<() => void>();
    attach(node, swipe({ onleft }));
    gesture(node, [200, 100], [100, 100], "mouse");
    gesture(node, [200, 100], [180, 100]);
    expect(onleft).not.toHaveBeenCalled();
  });

  it("stops listening when the attachment is cleaned up", () => {
    const node = document.createElement("div");
    const onleft = vi.fn<() => void>();
    const cleanup = attach(node, swipe({ onleft }));
    gesture(node, [200, 100], [100, 100]);
    expect(onleft).toHaveBeenCalledOnce();
    cleanup();
    gesture(node, [200, 100], [100, 100]);
    expect(onleft).toHaveBeenCalledOnce();
  });
});
