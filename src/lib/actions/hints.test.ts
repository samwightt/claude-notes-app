import { describe, expect, it } from "vite-plus/test";
import { hintFor, keyName, shortcutsFor } from "./hints.js";
import { arrowAndVim, createRegistry } from "./registry.js";

const action = (id: string, label: string, keys: string[]) => ({ id, label, keys, run: () => {} });

describe("hints", () => {
  it("joins an arrow and vim pair", () => {
    const registry = createRegistry();
    registry.register(action("a.newer", "Newer image", arrowAndVim.left));
    expect(hintFor(registry, "a.newer")).toBe("Newer image (← or h)");
    expect(shortcutsFor(registry, "a.newer")).toBe("ArrowLeft h");
  });

  it("names a single key", () => {
    const registry = createRegistry();
    registry.register(action("a.back", "Back to the board", ["Escape"]));
    expect(hintFor(registry, "a.back")).toBe("Back to the board (Esc)");
  });

  it("finds an action even while it is disabled", () => {
    const registry = createRegistry();
    registry.register({ ...action("a.off", "Off", ["x"]), enabled: () => false });
    expect(hintFor(registry, "a.off")).toBe("Off (x)");
  });

  it("has no hint for an unknown id", () => {
    const registry = createRegistry();
    expect(hintFor(registry, "missing")).toBeUndefined();
    expect(shortcutsFor(registry, "missing")).toBeUndefined();
  });

  it("spells out special keys", () => {
    expect(keyName("ArrowDown")).toBe("↓");
    expect(keyName(" ")).toBe("Space");
    expect(keyName("q")).toBe("q");
  });
});
