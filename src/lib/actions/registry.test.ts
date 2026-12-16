import { describe, expect, it, vi } from "vite-plus/test";
import { arrowAndVim, createRegistry, handleKeydown, isTypingTarget } from "./registry.js";

function target(props: object) {
  return props as EventTarget;
}

function keyEvent(key: string, init: Partial<KeyboardEvent> & { target?: unknown } = {}) {
  const { target, ...rest } = init;
  return {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    defaultPrevented: false,
    target: target ?? null,
    preventDefault: vi.fn<() => void>(),
    ...rest,
  } as unknown as KeyboardEvent;
}

describe("registry", () => {
  it("dispatches by any bound key", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "next", label: "Next", keys: arrowAndVim.right, run });
    expect(registry.dispatch("ArrowRight")).toBe(true);
    expect(registry.dispatch("l")).toBe(true);
    expect(registry.dispatch("x")).toBe(false);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("binds a vim key alongside every arrow key", () => {
    for (const keys of Object.values(arrowAndVim)) {
      expect(keys).toHaveLength(2);
      expect(keys[0]).toMatch(/^Arrow/);
      expect(keys[1]).toMatch(/^[a-z]$/);
    }
  });

  it("skips disabled actions in dispatch and list", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    let on = false;
    registry.register({ id: "a", label: "A", keys: ["a"], run, enabled: () => on });
    expect(registry.dispatch("a")).toBe(false);
    expect(registry.list()).toHaveLength(0);
    on = true;
    expect(registry.dispatch("a")).toBe(true);
    expect(registry.list()).toHaveLength(1);
  });

  it("unregisters and notifies subscribers", () => {
    const registry = createRegistry();
    const listener = vi.fn<() => void>();
    registry.subscribe(listener);
    const off = registry.register({ id: "a", label: "A", keys: ["a"], run: () => {} });
    off();
    expect(registry.list()).toHaveLength(0);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("rejects duplicate ids", () => {
    const registry = createRegistry();
    registry.register({ id: "a", label: "A", keys: ["a"], run: () => {} });
    expect(() => registry.register({ id: "a", label: "A", keys: ["b"], run: () => {} })).toThrow(
      "Action already registered: a",
    );
  });

  it("an old unregister does not remove a re-registered action", () => {
    const registry = createRegistry();
    const off = registry.register({ id: "a", label: "A", keys: ["a"], run: () => {} });
    off();
    registry.register({ id: "a", label: "A", keys: ["a"], run: () => {} });
    off();
    expect(registry.list()).toHaveLength(1);
  });
});

describe("typing guard", () => {
  it.each(["input", "textarea", "select"])("detects %s", (tagName: string) => {
    expect(isTypingTarget(target({ tagName: tagName.toUpperCase() }))).toBe(true);
  });

  it("detects contenteditable", () => {
    expect(isTypingTarget(target({ tagName: "DIV", isContentEditable: true }))).toBe(true);
  });

  it("ignores other elements", () => {
    expect(isTypingTarget(target({ tagName: "BODY" }))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });

  it("does not dispatch while typing", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "next", label: "Next", keys: ["j"], run });
    const event = keyEvent("j", { target: target({ tagName: "INPUT" }) });
    expect(handleKeydown(registry, event)).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("dispatches and prevents default outside inputs", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "next", label: "Next", keys: ["j"], run });
    const event = keyEvent("j", { target: target({ tagName: "BODY" }) });
    expect(handleKeydown(registry, event)).toBe(true);
    expect(run).toHaveBeenCalledOnce();
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });

  it("ignores events with modifier keys", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "next", label: "Next", keys: ["l"], run });
    expect(handleKeydown(registry, keyEvent("l", { metaKey: true }))).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });
});
