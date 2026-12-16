import { untrack } from "svelte";
import { registry, type Action, type PasteHandler } from "./registry.js";

export function useActions(getActions: () => Action[]) {
  $effect(() => {
    const actions = getActions();
    return untrack(() => registry.register(...actions));
  });
}

export function usePasteHandlers(getHandlers: () => PasteHandler[]) {
  $effect(() => {
    const handlers = getHandlers();
    return untrack(() => registry.registerPaste(...handlers));
  });
}
