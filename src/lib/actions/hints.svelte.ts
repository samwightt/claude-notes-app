import { onMount } from "svelte";
import { registry } from "./registry.js";
import { hintFor, shortcutsFor } from "./hints.js";

export function useHints() {
  let version = $state(0);
  onMount(() => registry.subscribe(() => version++));
  const track = <T>(value: () => T) => (version >= 0 ? value() : value());
  return {
    title: (id: string) => track(() => hintFor(registry, id)),
    shortcuts: (id: string) => track(() => shortcutsFor(registry, id)),
  };
}
