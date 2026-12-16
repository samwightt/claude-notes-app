<script lang="ts">
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { DENSITIES, DENSITY_LABELS, nextDensity, type Density } from "#lib/density.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";

  type Props = {
    density: Density;
    save?: (density: Density) => Promise<boolean>;
  };
  let { density = $bindable(), save = saveDensity }: Props = $props();

  async function saveDensity(value: Density) {
    const response = await fetch("/api/density", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ density: value }),
    }).catch(() => null);
    return !!response?.ok;
  }

  async function choose(value: Density) {
    if (value === density) return;
    const previous = density;
    density = value;
    if (!(await save(value)) && density === value) {
      density = previous;
      toasts.error("Could not save the tile density");
    }
  }

  useActions(() => [
    {
      id: "grid.density.cycle",
      label: "Cycle tile density (Compact, Comfortable, Large)",
      keys: ["d"],
      run: () => void choose(nextDensity(density)),
    },
  ]);
</script>

<div class="density" role="group" aria-label="Tile density">
  {#each DENSITIES as option (option)}
    <button
      type="button"
      class="secondary"
      aria-pressed={density === option}
      onclick={() => void choose(option)}
    >
      {DENSITY_LABELS[option]}
    </button>
  {/each}
</div>

<style>
  .density {
    display: inline-flex;
    gap: 0;
  }

  button {
    border-radius: 0;
  }

  button:first-child {
    border-radius: var(--radius) 0 0 var(--radius);
  }

  button:last-child {
    border-radius: 0 var(--radius) var(--radius) 0;
  }

  button[aria-pressed="true"] {
    border-color: var(--color-accent);
    color: var(--color-accent);
    box-shadow: var(--shadow-inset);
  }
</style>
