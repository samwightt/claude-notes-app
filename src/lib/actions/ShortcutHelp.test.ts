// @vitest-environment jsdom
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import ShortcutHelp from "./ShortcutHelp.svelte";
import { handleKeydown, registry } from "./registry.js";

function press(key: string, shiftKey = false) {
  const event = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
  document.body.dispatchEvent(event);
  handleKeydown(registry, event);
  flushSync();
}

const dialog = () => document.querySelector('[role="dialog"]');

describe("ShortcutHelp", () => {
  let component: ReturnType<typeof mount>;
  let unregister: () => void;
  let trigger: HTMLButtonElement;

  beforeEach(() => {
    trigger = document.createElement("button");
    document.body.append(trigger);
    trigger.focus();
    unregister = registry.register({
      id: "test.next",
      label: "Next thing",
      keys: ["j", "ArrowDown"],
      run: vi.fn<() => void>(),
    });
    component = mount(ShortcutHelp, { target: document.body });
    flushSync();
  });

  afterEach(() => {
    unmount(component);
    unregister();
    trigger.remove();
  });

  it("is closed until ? is pressed, and ? toggles it", () => {
    expect(dialog()).toBeNull();
    press("?", true);
    expect(dialog()).not.toBeNull();
    press("?", true);
    expect(dialog()).toBeNull();
  });

  it("closes on Escape", () => {
    press("?", true);
    press("Escape");
    expect(dialog()).toBeNull();
  });

  it("lists the registered actions with their keys", () => {
    press("?", true);
    const rows = [...document.querySelectorAll("li")].map((li) => li.textContent ?? "");
    const labels = registry.list().map((action) => action.label);
    expect(rows).toHaveLength(labels.length);
    for (const label of labels) expect(rows.some((row) => row.includes(label))).toBe(true);
    const next = rows.find((row) => row.includes("Next thing"));
    expect(next).toContain("j");
    expect(next).toContain("Down arrow");
  });

  it("moves focus into the dialog and returns it on close", () => {
    press("?", true);
    expect(document.activeElement).toBe(dialog());
    press("Escape");
    expect(document.activeElement).toBe(trigger);
  });
});
