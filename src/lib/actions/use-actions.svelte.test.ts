import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { registry } from "./registry.js";
import { useActions, usePasteHandlers } from "./use-actions.svelte.js";

describe("useActions", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup());
  });

  it("registers actions while the effect is alive and removes them on cleanup", () => {
    const cleanup = $effect.root(() => {
      useActions(() => [{ id: "test.scoped", label: "Scoped", keys: ["x"], run: () => {} }]);
    });
    flushSync();
    expect(registry.list().some((action) => action.id === "test.scoped")).toBe(true);

    cleanup();
    expect(registry.list().some((action) => action.id === "test.scoped")).toBe(false);
  });

  it("re-registers when reactive inputs change", () => {
    let label = $state("One");
    const cleanup = $effect.root(() => {
      useActions(() => [{ id: "test.reactive", label, keys: ["y"], run: () => {} }]);
    });
    cleanups.push(cleanup);
    flushSync();
    expect(registry.list().find((action) => action.id === "test.reactive")?.label).toBe("One");

    label = "Two";
    flushSync();
    expect(registry.list().find((action) => action.id === "test.reactive")?.label).toBe("Two");
  });
});

describe("usePasteHandlers", () => {
  it("registers paste handlers while the effect is alive and removes them on cleanup", () => {
    const data = { files: [] } as unknown as DataTransfer;
    const cleanup = $effect.root(() => {
      usePasteHandlers(() => [{ id: "test.paste", description: "Test paste", run: () => true }]);
    });
    flushSync();
    expect(registry.dispatchPaste(data)).toBe(true);

    cleanup();
    expect(registry.dispatchPaste(data)).toBe(false);
  });
});
