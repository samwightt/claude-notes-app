<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = { label?: string; onupload?: () => void; switcher?: Snippet };
  let { label, onupload, switcher }: Props = $props();
</script>

<header>
  <h2>
    Library
    {#if label}<span class="count">{label}</span>{/if}
  </h2>
  {#if onupload || switcher}
    <div class="tools">
      {#if onupload}
        <span class="hint">or paste, or drop files anywhere on the page</span>
        <button type="button" onclick={onupload}>Upload images</button>
      {/if}
      {@render switcher?.()}
    </div>
  {/if}
</header>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    flex-wrap: wrap;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
  }

  h2 {
    display: flex;
    gap: var(--space-2);
    align-items: center;
    margin: 0;
    font-size: var(--font-size);
  }

  .count,
  .hint {
    font-weight: normal;
    color: var(--color-text-muted);
  }

  .tools {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  @media (pointer: coarse) {
    .hint {
      display: none;
    }
  }
</style>
