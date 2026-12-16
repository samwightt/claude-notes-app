import { SvelteSet } from "svelte/reactivity";

export function createSelection() {
  const chosen = new SvelteSet<string>();
  return {
    has: (id: string) => chosen.has(id),
    toggle(id: string) {
      if (!chosen.delete(id)) chosen.add(id);
    },
    add: (id: string) => void chosen.add(id),
    clear: () => chosen.clear(),
    retain(ids: Iterable<string>) {
      const keep = new Set(ids);
      for (const id of chosen) if (!keep.has(id)) chosen.delete(id);
    },
    get size() {
      return chosen.size;
    },
    get ids() {
      return [...chosen];
    },
  };
}

export type Selection = ReturnType<typeof createSelection>;
