import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { longPress } from "./long-press.js";

function mount(onpress: () => void) {
  const node = document.createElement("div");
  document.body.append(node);
  const detach = longPress(onpress, 50)(node);
  return { node, detach: detach as () => void };
}

const pointer = (type: string, init: PointerEventInit = {}) =>
  new PointerEvent(type, { pointerType: "touch", bubbles: true, cancelable: true, ...init });

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("longPress", () => {
  it("fires after the delay on a held touch and swallows the click that follows", () => {
    vi.useFakeTimers();
    const onpress = vi.fn<() => void>();
    const { node } = mount(onpress);
    node.dispatchEvent(pointer("pointerdown"));
    vi.advanceTimersByTime(60);
    expect(onpress).toHaveBeenCalledTimes(1);
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    node.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    const next = new MouseEvent("click", { bubbles: true, cancelable: true });
    node.dispatchEvent(next);
    expect(next.defaultPrevented).toBe(false);
  });

  it("lets the next click through after a cancelled press", () => {
    vi.useFakeTimers();
    const onpress = vi.fn<() => void>();
    const { node } = mount(onpress);
    node.dispatchEvent(pointer("pointerdown"));
    vi.advanceTimersByTime(60);
    node.dispatchEvent(pointer("pointercancel"));
    vi.advanceTimersByTime(500);
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    node.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
  });

  it("does not fire for a short tap", () => {
    vi.useFakeTimers();
    const onpress = vi.fn<() => void>();
    const { node } = mount(onpress);
    node.dispatchEvent(pointer("pointerdown"));
    vi.advanceTimersByTime(20);
    node.dispatchEvent(pointer("pointerup"));
    vi.advanceTimersByTime(100);
    expect(onpress).not.toHaveBeenCalled();
  });

  it("cancels when the finger moves, as in a scroll", () => {
    vi.useFakeTimers();
    const onpress = vi.fn<() => void>();
    const { node } = mount(onpress);
    node.dispatchEvent(pointer("pointerdown", { clientX: 0, clientY: 0 }));
    node.dispatchEvent(pointer("pointermove", { clientX: 0, clientY: 30 }));
    vi.advanceTimersByTime(100);
    expect(onpress).not.toHaveBeenCalled();
  });

  it("ignores mouse presses", () => {
    vi.useFakeTimers();
    const onpress = vi.fn<() => void>();
    const { node } = mount(onpress);
    node.dispatchEvent(pointer("pointerdown", { pointerType: "mouse" }));
    vi.advanceTimersByTime(100);
    expect(onpress).not.toHaveBeenCalled();
  });

  it("stops listening when detached", () => {
    vi.useFakeTimers();
    const onpress = vi.fn<() => void>();
    const { node, detach } = mount(onpress);
    detach();
    node.dispatchEvent(pointer("pointerdown"));
    vi.advanceTimersByTime(100);
    expect(onpress).not.toHaveBeenCalled();
  });
});
