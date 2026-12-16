<script lang="ts">
  import DensitySwitch from "./DensitySwitch.svelte";
  import type { Density } from "#lib/density.js";

  type Props = { label?: string; onupload?: () => void; density?: Density };
  let { label, onupload, density = $bindable() }: Props = $props();
</script>

<header>
  <h2>
    Library
    {#if label}<span class="count">{label}</span>{/if}
  </h2>
  <div class="tools">
    {#if density}<DensitySwitch bind:density />{/if}
    {#if onupload}
      <button type="button" aria-label="Upload images" onclick={onupload}>
        <span class="full">Upload images</span><span class="short" aria-hidden="true">Upload</span>
      </button>
      <span class="hint">Paste or drop files anywhere</span>
    {/if}
  </div>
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

  .short {
    display: none;
  }

  @media (max-width: 640px) {
    .full {
      display: none;
    }

    .short {
      display: inline;
    }
  }

  @media (pointer: coarse) {
    .hint {
      display: none;
    }
  }
</style>
