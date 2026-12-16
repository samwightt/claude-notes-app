import { goto } from "$app/navigation";
import { useActions } from "#lib/actions/use-actions.svelte.js";

export function useDetailBack(boardHref: () => string, enabled?: () => boolean) {
  useActions(() => [
    {
      id: "detail.back",
      label: "Back to the board",
      keys: ["Escape"],
      run: () => void goto(boardHref()),
      enabled,
    },
  ]);
}
