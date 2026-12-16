<script lang="ts">
  import type { Snippet } from "svelte";
  import DensitySwitch from "./DensitySwitch.svelte";
  import type { Density } from "#lib/density.js";

  type Props = {
    label?: string;
    onupload?: () => void;
    density?: Density;
    switcher?: Snippet;
  };
  let { label, onupload, density = $bindable(), switcher }: Props = $props();
</script>

<header>
  <h2>
    Library
    {#if label}<span class="count">{label}</span>{/if}
  </h2>
  <div class="tools">
    {#if density}<DensitySwitch bind:density />{/if}
    {@render switcher?.()}
    {#if onupload}
      <button type="button" onclick={onupload}>Upload images</button>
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
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  @media (pointer: coarse) {
    .hint {
      display: none;
    }
  }
</style>
