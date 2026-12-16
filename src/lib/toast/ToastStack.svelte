<script lang="ts">
  import type { Snippet } from "svelte";
  import { stack } from "./stack.svelte.js";

  let { children }: { children: Snippet } = $props();

  let height = $state(0);

  $effect(() => {
    if (height === 0) return;
    const root = document.documentElement;
    root.style.setProperty(
      "--toast-clearance",
      `calc(${height}px + var(--space-3) + env(safe-area-inset-bottom))`,
    );
    return () => root.style.removeProperty("--toast-clearance");
  });
</script>

<div class="stack" bind:this={stack.host} bind:offsetHeight={height}>
  {@render children()}
</div>

<style>
  .stack {
    position: fixed;
    right: var(--space-3);
    bottom: var(--space-3);
    z-index: 20;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: var(--space-1);
    max-width: calc(100vw - 2 * var(--space-3));
    pointer-events: none;
  }

  .stack > :global(*) {
    pointer-events: auto;
  }

  @media (max-width: 600px) {
    .stack {
      right: var(--space-2);
      left: var(--space-2);
      bottom: calc(var(--space-2) + env(safe-area-inset-bottom));
      max-width: none;
      align-items: stretch;
    }
  }
</style>
