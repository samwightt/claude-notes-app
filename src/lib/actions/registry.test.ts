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
    shiftKey: false,
    isComposing: false,
    repeat: false,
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

describe("guards", () => {
  it("rejects an arrow binding without its vim key", () => {
    const registry = createRegistry();
    expect(() =>
      registry.register({ id: "a", label: "A", keys: ["ArrowDown"], run: () => {} }),
    ).toThrow("Action a binds ArrowDown without j");
  });

  it("only runs modal actions while one is active", () => {
    const registry = createRegistry();
    const page = vi.fn<() => void>();
    const dialog = vi.fn<() => void>();
    registry.register(
      { id: "page", label: "Page", keys: ["j"], run: page },
      { id: "dialog", label: "Dialog", keys: ["Escape"], run: dialog, modal: () => true },
    );
    expect(registry.dispatch("j")).toBe(false);
    expect(registry.dispatch("Escape")).toBe(true);
    expect(page).not.toHaveBeenCalled();
    expect(registry.list()).toHaveLength(2);
  });

  it("ignores repeats unless the action opts in", () => {
    const registry = createRegistry();
    const once = vi.fn<() => void>();
    const again = vi.fn<() => void>();
    registry.register(
      { id: "once", label: "Once", keys: ["?"], run: once },
      { id: "again", label: "Again", keys: ["j"], run: again, repeat: true },
    );
    registry.dispatch("?", true);
    registry.dispatch("j", true);
    expect(once).not.toHaveBeenCalled();
    expect(again).toHaveBeenCalledOnce();
  });

  it("leaves shift+arrow and composing keys alone", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "a", label: "A", keys: ["ArrowLeft", "h"], run });
    expect(handleKeydown(registry, keyEvent("ArrowLeft", { shiftKey: true }))).toBe(false);
    expect(handleKeydown(registry, keyEvent("h", { isComposing: true }))).toBe(false);
    expect(run).not.toHaveBeenCalled();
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

  it.each([
    ["Enter", { tagName: "BUTTON" }],
    [" ", { tagName: "BUTTON" }],
    ["Enter", { tagName: "A", hasAttribute: () => true }],
    [" ", { tagName: "DIV", getAttribute: () => "button" }],
    ["Enter", { tagName: "SUMMARY" }],
  ])("leaves %j to the focused %o", (key, props) => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "act", label: "Act", keys: [key], run });
    const event = keyEvent(key, { target: target(props) });
    expect(handleKeydown(registry, event)).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("still handles Enter and Space on non-interactive targets", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "act", label: "Act", keys: ["Enter", " "], run });
    expect(
      handleKeydown(registry, keyEvent("Enter", { target: target({ tagName: "BODY" }) })),
    ).toBe(true);
    expect(
      handleKeydown(
        registry,
        keyEvent(" ", { target: target({ tagName: "A", hasAttribute: () => false }) }),
      ),
    ).toBe(true);
    expect(
      handleKeydown(
        registry,
        keyEvent(" ", { target: target({ tagName: "A", hasAttribute: () => true }) }),
      ),
    ).toBe(true);
    expect(run).toHaveBeenCalledTimes(3);
  });

  it("treats vim keys as lowercase when Caps Lock is on", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "next", label: "Next", keys: ["j"], run });
    expect(handleKeydown(registry, keyEvent("J", { target: target({ tagName: "BODY" }) }))).toBe(
      true,
    );
    expect(run).toHaveBeenCalledOnce();
  });

  it("keeps Shift-modified letters distinct", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "next", label: "Next", keys: ["j"], run });
    expect(
      handleKeydown(
        registry,
        keyEvent("J", { shiftKey: true, target: target({ tagName: "BODY" }) }),
      ),
    ).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });
});
