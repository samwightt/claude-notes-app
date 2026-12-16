import { registry, type Action } from "./registry.js";

export function useActions(getActions: () => Action[]) {
  $effect(() => registry.register(...getActions()));
}
