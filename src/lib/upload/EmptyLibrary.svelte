<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = { dragging?: boolean; onchoose: () => void; children?: Snippet };
  let { dragging = false, onchoose, children }: Props = $props();
</script>

<div class="wrap">
  <div class="zone" class:dragging>
    <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true">
      <path
        d="M12 16V5m0 0-4 4m4-4 4 4M4 16v3h16v-3"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <p class="title">Nothing saved yet.</p>
    <p class="ways">
      Drop images here, paste them, or press <kbd>u</kbd> to choose files. Press <kbd>a</kbd> to add a link.
    </p>
    <div class="actions">
      <button type="button" onclick={onchoose}>Upload images</button>
      {@render children?.()}
    </div>
  </div>
</div>

<style>
  .wrap {
    padding: var(--space-4);
  }

  .zone {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-4) var(--space-3);
    border: 2px dashed var(--color-control-border);
    border-radius: var(--radius);
    color: var(--color-text-muted);
    text-align: center;
    transition:
      border-color var(--duration-base) var(--ease),
      background-color var(--duration-base) var(--ease),
      color var(--duration-base) var(--ease);
  }

  .zone.dragging {
    border-color: var(--color-accent);
    background: var(--color-overlay);
    color: var(--color-accent);
  }

  p {
    margin: 0;
  }

  .title {
    color: var(--color-text);
    font-size: var(--font-size-large);
    font-weight: bold;
  }

  kbd {
    padding: 0 var(--space-1);
    border: 1px solid var(--color-control-border);
    border-radius: var(--radius);
    background: var(--color-surface-raised);
    color: var(--color-text);
    font: inherit;
    font-weight: bold;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-2);
    width: 100%;
    margin-top: var(--space-1);
  }

  @media (pointer: coarse) {
    .ways {
      display: none;
    }

    .actions :global(button) {
      min-height: var(--touch-target);
    }
  }
</style>
