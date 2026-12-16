import type { Attachment } from "svelte/attachments";

const MOVE_TOLERANCE = 10;

export function longPress(onpress: () => void, delay = 500): Attachment<HTMLElement> {
  return (node) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let origin = { x: 0, y: 0 };
    let fired = false;

    const cancel = () => {
      clearTimeout(timer);
      timer = undefined;
    };

    const down = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      fired = false;
      origin = { x: event.clientX, y: event.clientY };
      cancel();
      timer = setTimeout(() => {
        fired = true;
        onpress();
      }, delay);
    };

    const move = (event: PointerEvent) => {
      if (!timer) return;
      if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > MOVE_TOLERANCE) cancel();
    };

    const swallow = (event: Event) => {
      if (!fired) return;
      fired = false;
      event.preventDefault();
      event.stopPropagation();
    };

    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", move);
    const release = () => {
      cancel();
      if (fired) setTimeout(() => (fired = false), 400);
    };

    node.addEventListener("pointerup", release);
    node.addEventListener("pointercancel", release);
    node.addEventListener("contextmenu", swallow);
    node.addEventListener("click", swallow, true);
    return () => {
      cancel();
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", release);
      node.removeEventListener("pointercancel", release);
      node.removeEventListener("contextmenu", swallow);
      node.removeEventListener("click", swallow, true);
    };
  };
}
