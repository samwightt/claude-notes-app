import { createSubscriber } from "svelte/reactivity";
import { registry } from "./registry.js";
import { hintFor, shortcutsFor } from "./hints.js";

export function useHints() {
  const subscribe = createSubscriber((update) => registry.subscribe(update));
  return {
    title: (id: string) => {
      subscribe();
      return hintFor(registry, id);
    },
    shortcuts: (id: string) => {
      subscribe();
      return shortcutsFor(registry, id);
    },
  };
}
