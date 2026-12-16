<script lang="ts">
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { dateFields, dateFilterKeys, dateFilterQuery, type DateField } from "./date-filter.js";
  import { datePresets, describeRange, fieldLabels, localDay } from "./date-presets.js";
  import { pageHref } from "./pagination.js";

  let {
    query,
    onchange,
    now = new Date(),
    tz = -new Date().getTimezoneOffset(),
  }: {
    query: string;
    onchange: (href: string) => void;
    now?: Date;
    tz?: number;
  } = $props();

  let pending = $state<string | null>(null);
  $effect.pre(() => {
    void query;
    pending = null;
  });
  const current = $derived(new URLSearchParams(pending ?? query));
  const normal = $derived(dateFilterQuery(current));
  const field = $derived((normal.get("field") ?? "uploaded") as DateField);
  const sort = $derived(normal.get("sort") === "oldest" ? "oldest" : "newest");
  const from = $derived(normal.get("from"));
  const to = $derived(normal.get("to"));
  const summary = $derived(describeRange(field, from, to));
  let open = $state(false);

  function apply(changes: Record<string, string | null>) {
    const next = new URLSearchParams(current);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (next.get("from") || next.get("to")) next.set("tz", String(tz));
    const result = dateFilterQuery(next);
    for (const [key, value] of next) {
      if (!(dateFilterKeys as readonly string[]).includes(key)) result.append(key, value);
    }
    pending = result.toString();
    onchange(pageHref(1, result));
  }

  const clear = () => apply({ from: null, to: null });

  useActions(() => [
    {
      id: "board.sort-newest",
      label: "Sort newest first",
      keys: ["<"],
      run: () => apply({ sort: null }),
    },
    {
      id: "board.sort-oldest",
      label: "Sort oldest first",
      keys: [">"],
      run: () => apply({ sort: "oldest" }),
    },
    {
      id: "board.clear-date-filter",
      label: "Clear date filter",
      keys: ["x"],
      run: clear,
      enabled: () => !!(from || to),
    },
  ]);
</script>

<div class="bar">
  <button
    type="button"
    class="secondary toggle"
    aria-expanded={open}
    aria-controls="date-filter-controls"
    onclick={() => (open = !open)}
  >
    Dates{summary ? " (1)" : ""}
  </button>
  <div id="date-filter-controls" class="controls" class:open role="group" aria-label="Date filter">
    <label>
      <span aria-hidden="true">Date</span>
      <select aria-label="Date field" value={field} onchange={(event) => apply({ field: event.currentTarget.value })}>
        {#each dateFields as option (option)}
          <option value={option}>{fieldLabels[option]}</option>
        {/each}
      </select>
    </label>
    <label>
      From
      <input
        type="date"
        value={from ?? ""}
        onchange={(event) => apply({ from: event.currentTarget.value || null })}
      />
    </label>
    <label>
      To
      <input
        type="date"
        value={to ?? ""}
        onchange={(event) => apply({ to: event.currentTarget.value || null })}
      />
    </label>
    <span class="presets" role="group" aria-label="Quick ranges">
      {#each datePresets as preset (preset.id)}
        <button
          type="button"
          class="secondary"
          onclick={() => apply(preset.range(localDay(now, tz)))}
        >
          {preset.label}
        </button>
      {/each}
    </span>
    <button
      type="button"
      class="secondary"
      onclick={() => apply({ sort: sort === "newest" ? "oldest" : null })}
    >
      {sort === "newest" ? "Newest first" : "Oldest first"}
    </button>
  </div>
  {#if summary}
    <span class="chip" role="status">
      {summary}
      <button type="button" class="remove" aria-label="Clear date filter" onclick={clear}>×</button>
    </span>
  {/if}
</div>

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    border-bottom: 1px solid var(--color-border);
    background: var(--color-surface-raised);
  }

  .controls {
    display: none;
    flex-wrap: wrap;
    align-items: end;
    gap: var(--space-2);
    width: 100%;
  }

  .controls.open {
    display: flex;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 2px;
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
  }

  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    padding: 1px var(--space-2);
    border: 1px solid var(--color-control-border);
    border-radius: var(--radius);
    background: var(--color-field);
    box-shadow: var(--shadow-inset);
  }

  .remove {
    min-height: 0;
    padding: 0 var(--space-1);
    border: 0;
    background: none;
    box-shadow: none;
    color: var(--color-text-muted);
    cursor: pointer;
  }

  @media (min-width: 720px) {
    .toggle {
      display: none;
    }

    .controls {
      display: flex;
      width: auto;
    }
  }

  @media (pointer: coarse) {
    .controls :is(input, select, button),
    .remove {
      min-height: var(--touch-target);
    }
  }
</style>
