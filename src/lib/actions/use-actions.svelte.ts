import { untrack } from "svelte";
import { registry, type Action } from "./registry.js";

export function useActions(getActions: () => Action[]) {
  $effect(() => {
    const actions = getActions();
    return untrack(() => registry.register(...actions));
  });
}
