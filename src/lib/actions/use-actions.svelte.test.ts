import { flushSync } from "svelte";
import { describe, expect, it } from "vite-plus/test";
import { registry } from "./registry.js";
import { useActions } from "./use-actions.svelte.js";

describe("useActions", () => {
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
    flushSync();
    expect(registry.list().find((action) => action.id === "test.reactive")?.label).toBe("One");

    label = "Two";
    flushSync();
    expect(registry.list().find((action) => action.id === "test.reactive")?.label).toBe("Two");
    cleanup();
  });
});
