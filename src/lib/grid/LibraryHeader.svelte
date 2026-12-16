<script lang="ts">
  import DensitySwitch from "./DensitySwitch.svelte";
  import type { Density } from "#lib/density.js";
  import type { Snippet } from "svelte";

  type Props = {
    label?: string;
    onupload?: () => void;
    density?: Density;
    switcher?: Snippet;
    actions?: Snippet;
  };
  let { label, onupload, density = $bindable(), switcher, actions }: Props = $props();
</script>

<header>
  <h2>
    Library
    {#if label}<span class="count">{label}</span>{/if}
  </h2>
  <div class="tools">
    {@render actions?.()}
    {#if onupload}
      <button type="button" aria-label="Upload images" onclick={onupload}>
        <span class="full">Upload images</span><span class="short" aria-hidden="true">Upload</span>
      </button>
      <span class="hint">Paste or drop files anywhere</span>
    {/if}
    {#if density || switcher}
      <span class="density">
        {@render switcher?.()}
        {#if density}<DensitySwitch bind:density />{/if}
      </span>
      <span class="break"></span>
    {/if}
    <span class="touch-hint">Touch and hold a tile to select</span>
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
    flex: 1 1 auto;
    display: flex;
    gap: var(--space-2);
    align-items: center;
    margin: 0;
    font-size: var(--font-size);
  }

  .touch-hint {
    display: none;
  }

  .count,
  .hint,
  .touch-hint {
    font-weight: normal;
    color: var(--color-text-muted);
  }

  .tools {
    display: contents;
  }

  .density {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    margin-left: auto;
  }

  .break {
    display: none;
  }

  @media (max-width: 640px) {
    h2 {
      order: -2;
    }

    .density,
    .break {
      order: -1;
    }

    .break {
      display: block;
      flex: 0 0 100%;
      height: 0;
      margin-top: calc(-1 * var(--space-2));
    }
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

    .touch-hint {
      display: block;
      flex-basis: 100%;
    }
  }
</style>
