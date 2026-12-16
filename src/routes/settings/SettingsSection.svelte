<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = { id: string; title: string; children?: Snippet };
  let { id, title, children }: Props = $props();
</script>

<section {id} class="panel" aria-labelledby="{id}-heading">
  <h2 id="{id}-heading">{title}</h2>
  <div class="body">
    {#if children}
      {@render children()}
    {:else}
      <p class="empty">Nothing to configure here yet.</p>
    {/if}
  </div>
</section>

<style>
  .panel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    scroll-margin-top: var(--space-2);
  }

  h2 {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
    font-size: var(--font-size);
  }

  .body {
    padding: var(--space-3);
  }

  .empty {
    margin: 0;
    color: var(--color-text-muted);
  }
</style>
