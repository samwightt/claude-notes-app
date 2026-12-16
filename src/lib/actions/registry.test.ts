import { describe, expect, it, vi } from "vite-plus/test";
import {
  arrowAndVim,
  createRegistry,
  handleKeydown,
  handlePaste,
  isTypingTarget,
  shiftArrowAndVim,
} from "./registry.js";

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

  it("runs the Escape action from the highest layer first", () => {
    const registry = createRegistry();
    const ran: string[] = [];
    const bind = (id: string, layer?: "dialog" | "form" | "toast" | "page") => ({
      id,
      label: id,
      keys: ["Escape"],
      layer,
      run: () => void ran.push(id),
    });
    const off = registry.register(bind("back"), bind("toast", "toast"), bind("form", "form"));
    registry.register(bind("dialog", "dialog"));
    registry.dispatch("Escape");
    expect(ran).toEqual(["dialog"]);
    off();
    expect(registry.collisions()).toEqual([]);
  });

  it("falls through lower layers as higher ones disable", () => {
    const registry = createRegistry();
    let toastShown = true;
    const ran: string[] = [];
    registry.register(
      { id: "back", label: "Back", keys: ["Escape"], run: () => void ran.push("back") },
      {
        id: "toast",
        label: "Toast",
        keys: ["Escape"],
        layer: "toast",
        enabled: () => toastShown,
        run: () => {
          ran.push("toast");
          toastShown = false;
        },
      },
    );
    registry.dispatch("Escape");
    registry.dispatch("Escape");
    expect(ran).toEqual(["toast", "back"]);
  });

  it("reports two enabled actions on the same key and layer", () => {
    const onCollision = vi.fn<(collision: { key: string; ids: string[] }) => void>();
    const registry = createRegistry({ onCollision });
    registry.register({ id: "a", label: "A", keys: ["x"], run: () => {} });
    expect(onCollision).not.toHaveBeenCalled();
    registry.register({ id: "b", label: "B", keys: ["x", "y"], run: () => {} });
    expect(onCollision).toHaveBeenCalledWith({ key: "x", ids: ["a", "b"] });
    expect(registry.collisions()).toEqual([{ key: "x", ids: ["a", "b"] }]);
    registry.dispatch("x");
    expect(onCollision).toHaveBeenCalledTimes(2);
  });

  it("does not report disabled, modal-hidden or differently layered overlaps", () => {
    const onCollision = vi.fn<() => void>();
    const registry = createRegistry({ onCollision });
    registry.register(
      { id: "a", label: "A", keys: ["x"], run: () => {} },
      { id: "off", label: "Off", keys: ["x"], run: () => {}, enabled: () => false },
      { id: "toast", label: "Toast", keys: ["x"], layer: "toast", run: () => {} },
    );
    expect(onCollision).not.toHaveBeenCalled();
    registry.register({ id: "m", label: "M", keys: ["x"], run: () => {}, modal: () => true });
    expect(onCollision).not.toHaveBeenCalled();
  });

  it("logs collisions to the console by default", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const registry = createRegistry();
    registry.register(
      { id: "a", label: "A", keys: ["x"], run: () => {} },
      { id: "b", label: "B", keys: ["x"], run: () => {} },
    );
    expect(error).toHaveBeenCalledWith(expect.stringContaining("a, b"));
    error.mockRestore();
  });

  it("lists each action once", () => {
    const registry = createRegistry();
    registry.register({ id: "a", label: "A", keys: ["Escape", "q"], run: () => {} });
    expect(registry.list().map((action) => action.id)).toEqual(["a"]);
  });

  it("only dispatches allowInInputs actions while typing", () => {
    const registry = createRegistry();
    const plain = vi.fn<() => void>();
    const inInput = vi.fn<() => void>();
    registry.register(
      { id: "plain", label: "Plain", keys: ["Escape"], run: plain, layer: "page" },
      {
        id: "input",
        label: "Input",
        keys: ["Escape"],
        run: inInput,
        layer: "form",
        allowInInputs: true,
      },
    );
    expect(registry.dispatch("Escape", false, true)).toBe(true);
    expect(inInput).toHaveBeenCalledTimes(1);
    expect(plain).not.toHaveBeenCalled();
    registry.register({ id: "other", label: "O", keys: ["z"], run: plain });
    expect(registry.dispatch("z", false, true)).toBe(false);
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

  it("leaves shift+arrow alone for plain arrow bindings and composing keys alone", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "a", label: "A", keys: ["ArrowLeft", "h"], run });
    expect(handleKeydown(registry, keyEvent("ArrowLeft", { shiftKey: true }))).toBe(false);
    expect(handleKeydown(registry, keyEvent("h", { isComposing: true }))).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it("dispatches shift+arrow as its own key and pairs it with the shifted vim key", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "m", label: "M", keys: shiftArrowAndVim.left, run });
    expect(handleKeydown(registry, keyEvent("ArrowLeft", { shiftKey: true }))).toBe(true);
    expect(handleKeydown(registry, keyEvent("H", { shiftKey: true }))).toBe(true);
    expect(handleKeydown(registry, keyEvent("ArrowLeft"))).toBe(false);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("rejects a shift+arrow binding without its vim key", () => {
    expect(() =>
      createRegistry().register({
        id: "bad",
        label: "Bad",
        keys: ["Shift+ArrowLeft"],
        run: () => {},
      }),
    ).toThrow(/Shift\+ArrowLeft without H/);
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

  it("lets allowInInputs actions handle non-printing keys while typing", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "c", label: "C", keys: ["Escape", "c"], run, allowInInputs: true });
    const input = target({ tagName: "INPUT" });
    expect(handleKeydown(registry, keyEvent("Escape", { target: input }))).toBe(true);
    expect(handleKeydown(registry, keyEvent("c", { target: input }))).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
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

  it("dispatches and lists with the user's overridden keys", () => {
    const registry = createRegistry();
    const run = vi.fn<() => void>();
    registry.register({ id: "next", label: "Next", keys: arrowAndVim.right, run });
    registry.setOverrides({ next: ["n"] });
    expect(registry.dispatch("ArrowRight")).toBe(false);
    expect(registry.dispatch("n")).toBe(true);
    expect(run).toHaveBeenCalledOnce();
    expect(registry.list()[0].keys).toEqual(["n"]);
    registry.setOverrides({});
    expect(registry.dispatch("l")).toBe(true);
  });

  it("notifies subscribers and reports collisions when overrides change", () => {
    const onCollision = vi.fn<(collision: unknown) => void>();
    const registry = createRegistry({ onCollision });
    registry.register(
      { id: "a", label: "A", keys: ["a"], run: () => {} },
      { id: "b", label: "B", keys: ["b"], run: () => {} },
    );
    const listener = vi.fn<() => void>();
    registry.subscribe(listener);
    registry.setOverrides({ b: ["a"] });
    expect(listener).toHaveBeenCalledOnce();
    expect(onCollision).toHaveBeenCalledWith({ key: "a", ids: ["a", "b"] });
  });

  it("remembers actions after they unregister, with their default keys", () => {
    const registry = createRegistry();
    const unregister = registry.register({
      id: "detail.back",
      label: "Back",
      keys: ["Escape"],
      layer: "dialog",
      run: () => {},
      enabled: () => false,
    });
    registry.setOverrides({ "detail.back": ["b"] });
    unregister();
    expect(registry.list()).toEqual([]);
    expect(registry.known()).toEqual([
      { id: "detail.back", label: "Back", keys: ["Escape"], layer: "dialog" },
    ]);
  });
});

describe("registry find", () => {
  it("returns a registered action by id even when it is disabled", () => {
    const registry = createRegistry();
    registry.register({
      id: "x.one",
      label: "One",
      keys: ["1"],
      run: () => {},
      enabled: () => false,
    });
    expect(registry.find("x.one")?.label).toBe("One");
    expect(registry.find("x.two")).toBeUndefined();
  });

  it("does not notify when the overrides are unchanged", () => {
    const registry = createRegistry();
    const listener = vi.fn<() => void>();
    registry.subscribe(listener);
    registry.setOverrides({ a: ["x"] });
    registry.setOverrides({ a: ["x"] });
    expect(listener).toHaveBeenCalledOnce();
  });

  it("finds an action with the user's overridden keys", () => {
    const registry = createRegistry();
    registry.register({ id: "next", label: "Next", keys: ["l"], run: () => {} });
    registry.setOverrides({ next: ["n"] });
    expect(registry.find("next")?.keys).toEqual(["n"]);
    expect(registry.find("missing")).toBeUndefined();
  });

  it("lists the catalog first, with registered actions that are not in it after", () => {
    const registry = createRegistry({
      catalog: [{ id: "a", label: "A", keys: ["a"], layer: "form" }],
    });
    registry.register(
      { id: "a", label: "A page", keys: ["z"], run: () => {} },
      { id: "b", label: "B", keys: ["b"], run: () => {} },
    );
    expect(registry.known()).toEqual([
      { id: "a", label: "A", keys: ["a"], layer: "form" },
      { id: "b", label: "B", keys: ["b"], layer: "page" },
    ]);
    expect(createRegistry({ catalog: [{ id: "c", label: "C", keys: ["c"] }] }).known()).toEqual([
      { id: "c", label: "C", keys: ["c"], layer: "page" },
    ]);
  });
});

describe("paste handlers", () => {
  const data = { files: [] } as unknown as DataTransfer;
  const pasteEvent = (
    init: { target?: unknown; clipboardData?: unknown; defaultPrevented?: boolean } = {},
  ) =>
    ({
      defaultPrevented: false,
      clipboardData: data,
      target: null,
      preventDefault: vi.fn<() => void>(),
      ...init,
    }) as unknown as ClipboardEvent;

  it("runs handlers until one claims the paste and then prevents the default", () => {
    const registry = createRegistry();
    const first = vi.fn<(d: DataTransfer) => boolean>(() => false);
    const second = vi.fn<(d: DataTransfer) => boolean>(() => true);
    const third = vi.fn<(d: DataTransfer) => boolean>(() => true);
    registry.registerPaste(
      { id: "a", description: "x", run: first },
      { id: "b", description: "x", run: second },
      { id: "c", description: "x", run: third },
    );
    const event = pasteEvent();
    expect(handlePaste(registry, event)).toBe(true);
    expect(first).toHaveBeenCalledWith(data);
    expect(second).toHaveBeenCalledOnce();
    expect(third).not.toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });

  it("leaves the paste alone when nothing claims it", () => {
    const registry = createRegistry();
    registry.registerPaste({ id: "a", description: "x", run: () => false });
    const event = pasteEvent();
    expect(handlePaste(registry, event)).toBe(false);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("ignores typing targets, handled events and missing clipboard data", () => {
    const registry = createRegistry();
    const run = vi.fn<(d: DataTransfer) => boolean>(() => true);
    registry.registerPaste({ id: "a", description: "x", run });
    expect(handlePaste(registry, pasteEvent({ target: target({ tagName: "INPUT" }) }))).toBe(false);
    expect(handlePaste(registry, pasteEvent({ target: target({ tagName: "TEXTAREA" }) }))).toBe(
      false,
    );
    expect(handlePaste(registry, pasteEvent({ defaultPrevented: true }))).toBe(false);
    expect(handlePaste(registry, pasteEvent({ clipboardData: null }))).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it("skips disabled handlers and stops calling unregistered ones", () => {
    const registry = createRegistry();
    const run = vi.fn<(d: DataTransfer) => boolean>(() => true);
    const off = registry.registerPaste({ id: "a", description: "x", run, enabled: () => false });
    expect(registry.dispatchPaste(data)).toBe(false);
    off();
    registry.registerPaste({ id: "a", description: "x", run: () => true });
    expect(registry.dispatchPaste(data)).toBe(true);
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses a duplicate id", () => {
    const registry = createRegistry();
    registry.registerPaste({ id: "a", description: "x", run: () => false });
    expect(() => registry.registerPaste({ id: "a", description: "x", run: () => false })).toThrow(
      /already registered/,
    );
  });
});
