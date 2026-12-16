<script lang="ts">
  import PanelOpener from "./PanelOpener.svelte";
  import { useCapturePanel } from "./use-capture-panel.svelte.js";
  import { openPanel } from "./open-panel.svelte.js";

  let { onshow, onclose }: { onshow?: () => void; onclose?: () => void } = $props();
  const panel = useCapturePanel({
    id: "note",
    open: { actionId: "fixture.open", label: "Open the fixture", key: "f" },
    cancel: { actionId: "fixture.cancel", label: "Close the fixture" },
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
