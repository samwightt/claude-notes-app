<script lang="ts">
  import { untrack } from "svelte";
  import type { Action } from "#lib/actions/registry.js";
  import PanelOpener from "./PanelOpener.svelte";
  import { useCapturePanel } from "./use-capture-panel.svelte.js";
  import { openPanel } from "./open-panel.svelte.js";

  type Props = {
    open: Pick<Action, "id" | "label" | "keys">;
    cancel: Pick<Action, "id" | "label" | "keys" | "layer">;
    onshow?: () => void;
    onclose?: () => void;
  };
  let { open, cancel, onshow, onclose }: Props = $props();
  const panel = useCapturePanel({
    id: "note",
    open: untrack(() => ({ ...open })),
    cancel: untrack(() => ({ ...cancel })),
    onshow: () => onshow?.(),
    onclose: () => onclose?.(),
  });
  const other = () => (openPanel.current = "link");
</script>

<PanelOpener {panel} label="Open fixture" />
<button type="button" onclick={other}>Other panel</button>
{#if panel.open}
  <input aria-label="Field" {@attach panel.field} />
  <button type="button" onclick={() => void panel.close()}>Close fixture</button>
{/if}
