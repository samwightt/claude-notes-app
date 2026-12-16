<script lang="ts">
  import type { CapturePanel } from "./use-capture-panel.svelte.js";

  let { panel, label }: { panel: CapturePanel; label: string } = $props();
</script>

<button
  type="button"
  class="secondary"
  aria-expanded={panel.open}
  onclick={panel.show}
  {@attach panel.opener}
>
  {label}
</button>

<style>
  @media (max-width: 640px), (pointer: coarse) {
    button {
      min-height: var(--touch-target);
    }
  }
</style>
