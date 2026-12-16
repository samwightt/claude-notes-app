<script lang="ts">
  import Thumbnail from "#lib/grid/Thumbnail.svelte";
  import type { BoardItem } from "#lib/grid/board-item.js";
  import { memoryFields, type MemoryField } from "./on-this-day.js";

  type Group = { yearsAgo: number; label: string; items: BoardItem[] };
  let {
    groups,
    field,
    fieldHref,
  }: { groups: Group[]; field: MemoryField; fieldHref: (field: MemoryField) => string } = $props();

  const fieldLabels = { uploaded: "Saved", taken: "Taken" } as const;

  function name(item: BoardItem) {
    if (item.kind === "link") return item.title ?? item.host;
    if (item.kind === "set") return item.name;
    return item.name ?? "Untitled";
  }
</script>

<section class="panel" data-wide>
  <h2>
    On this day
    <span class="fields">
      {#each memoryFields as option (option)}
        <a
          href={fieldHref(option)}
          aria-current={option === field ? "true" : undefined}
          class:active={option === field}>{fieldLabels[option]}</a
        >
      {/each}
    </span>
  </h2>
  {#if groups.length === 0}
    <p class="placeholder">Nothing saved on this day in earlier years.</p>
  {:else}
    {#each groups as group (group.yearsAgo)}
      <section aria-label={group.label}>
        <h3>{group.label}</h3>
        <ul>
          {#each group.items as item (item.id)}
            <li>
              <a href={`/items/${item.id}`} class="tile" class:text={item.kind !== "image"}>
                {#if item.kind === "image"}
                  <Thumbnail id={item.id} />
                {:else if item.kind === "note"}
                  <span class="excerpt">{item.excerpt}</span>
                {:else}
                  <span class="excerpt">{name(item)}</span>
                {/if}
              </a>
              <span class="name" title={name(item)}>{name(item)}</span>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {/if}
</section>

<style>
  .panel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  h2 {
    display: flex;
    justify-content: space-between;
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
    font-size: var(--font-size);
  }

  .fields {
    display: flex;
    gap: var(--space-2);
    font-weight: normal;
  }

  .fields a {
    color: var(--color-text-muted);
  }

  .fields a.active {
    color: var(--color-text);
    font-weight: bold;
  }

  h3 {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    border-bottom: 1px solid var(--color-border);
    font-size: var(--font-size-small);
    color: var(--color-text-muted);
  }

  .placeholder {
    margin: var(--space-4);
    padding: var(--space-4) var(--space-3);
    border: 2px dashed var(--color-control-border);
    border-radius: var(--radius);
    color: var(--color-text-muted);
    text-align: center;
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--tile-min), 1fr));
    gap: var(--space-2);
    margin: 0;
    padding: var(--space-2);
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .tile {
    display: block;
    aspect-ratio: 1;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface-raised);
    box-shadow: var(--shadow-inset);
    color: inherit;
    text-decoration: none;
  }

  .tile.text {
    padding: var(--space-2);
    background: var(--gradient-bar);
  }

  .excerpt {
    display: block;
    overflow: hidden;
    font-size: var(--font-size-small);
    line-height: 1.35;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .name {
    overflow: hidden;
    font-size: var(--font-size-small);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
