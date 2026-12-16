<script lang="ts">
  import Thumbnail from "#lib/grid/Thumbnail.svelte";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { setTrashed } from "./client.js";
  import { LOW_DAYS, remainingLabel } from "./retention.js";

  type TrashedItem = {
    id: string;
    kind: "image" | "note" | "link";
    name: string | null;
    excerpt: string | null;
    daysLeft: number;
  };
  let { items }: { items: TrashedItem[] } = $props();

  useActions(() => [
    {
      id: "trash.restore-newest",
      label: "Restore the most recently trashed item",
      keys: ["r"],
      run: () => void setTrashed(items[0].id, false),
      enabled: () => items.length > 0,
    },
  ]);
</script>

<section class="panel" data-wide>
  <h2>
    Trash
    {#if items.length > 0}
      <span class="count">{items.length} {items.length === 1 ? "item" : "items"}</span>
    {/if}
  </h2>
  {#if items.length === 0}
    <div class="empty">
      <p class="placeholder">The trash is empty.</p>
    </div>
  {:else}
    <ul>
      {#each items as item (item.id)}
        <li>
          <div class="thumb" class:note={item.kind !== "image"}>
            {#if item.kind !== "image"}
              <span class="excerpt">{item.excerpt}</span>
            {:else}
              <Thumbnail id={item.id} retry={items} />
            {/if}
            <span class="badge" class:low={item.daysLeft <= LOW_DAYS}>{remainingLabel(item.daysLeft)}</span>
          </div>
          <span class="name" title={item.name ?? undefined}>{item.name ?? "Untitled"}</span>
          <button
            type="button"
            class="secondary"
            aria-label={`Restore ${item.name ?? "item"}`}
            onclick={() => setTrashed(item.id, false)}
          >
            Restore
          </button>
        </li>
      {/each}
    </ul>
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

  .count {
    font-weight: normal;
    color: var(--color-text-muted);
  }

  .empty {
    padding: var(--space-4);
  }

  .placeholder {
    margin: 0;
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

  .thumb {
    position: relative;
    aspect-ratio: 1;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface-raised);
    box-shadow: var(--shadow-inset);
  }

  .thumb.note {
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

  .badge {
    position: absolute;
    top: var(--space-1);
    right: var(--space-1);
    padding: 0 var(--space-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-overlay);
    color: var(--color-text);
    font-size: var(--font-size-small);
  }

  .badge.low {
    border-color: var(--color-warning);
    color: var(--color-warning);
    font-weight: bold;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-text-muted);
  }
</style>
