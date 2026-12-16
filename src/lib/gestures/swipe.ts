import type { Attachment } from "svelte/attachments";

export type SwipeHandlers = { onleft?: () => void; onright?: () => void };

export const SWIPE_DISTANCE = 50;

export function swipeDirection(dx: number, dy: number) {
  if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  return dx < 0 ? "left" : "right";
}

export function swipe(handlers: SwipeHandlers): Attachment<HTMLElement> {
  return (node) => {
    let start: { id: number; x: number; y: number } | null = null;

    const down = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      start = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const up = (event: PointerEvent) => {
      if (!start || start.id !== event.pointerId) return;
      const direction = swipeDirection(event.clientX - start.x, event.clientY - start.y);
      start = null;
      if (direction === "left") handlers.onleft?.();
      if (direction === "right") handlers.onright?.();
    };
    const cancel = () => (start = null);

    node.addEventListener("pointerdown", down);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", cancel);
    return () => {
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointerup", up);
      node.removeEventListener("pointercancel", cancel);
    };
  };
}
