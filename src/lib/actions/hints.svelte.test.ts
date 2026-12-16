import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { useHints } from "./hints.svelte.js";
import { registry } from "./registry.js";

describe("useHints", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

  it("updates when an action is registered, changed or removed", () => {
    const seen: Array<[string | undefined, string | undefined]> = [];
    cleanups.push(
      $effect.root(() => {
        const hints = useHints();
        $effect(() => {
          seen.push([hints.title("hints.test"), hints.shortcuts("hints.test")]);
        });
      }),
    );
    flushSync();
    expect(seen.at(-1)).toEqual([undefined, undefined]);

    const action = { id: "hints.test", label: "Test", keys: ["a"], run: () => {} };
    const remove = registry.register(action);
    flushSync();
    expect(seen.at(-1)).toEqual(["Test (a)", "a"]);

    remove();
    const unregister = registry.register({ ...action, keys: ["b"] });
    cleanups.push(unregister);
    flushSync();
    expect(seen.at(-1)).toEqual(["Test (b)", "b"]);

    unregister();
    flushSync();
    expect(seen.at(-1)).toEqual([undefined, undefined]);
  });
});
