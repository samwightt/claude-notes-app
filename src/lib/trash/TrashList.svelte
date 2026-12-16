<script lang="ts">
  import Thumbnail from "#lib/grid/Thumbnail.svelte";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { setTrashed } from "./client.js";
  import { remainingLabel } from "./retention.js";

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

<section class="panel">
  <h2>
    Trash
    {#if items.length > 0}
      <span class="count">{items.length} {items.length === 1 ? "item" : "items"}</span>
    {/if}
  </h2>
  {#if items.length === 0}
    <p>The trash is empty.</p>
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
          </div>
          <span class="left">{remainingLabel(item.daysLeft)}</span>
          <button type="button" aria-label={`Restore ${item.name ?? "item"}`} onclick={() => setTrashed(item.id, false)}>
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

  .count,
  .left {
    font-weight: normal;
    color: var(--color-text-muted);
  }

  p {
    margin: 0;
    padding: var(--space-3);
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
    gap: var(--space-2);
    margin: 0;
    padding: var(--space-2);
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .thumb {
    aspect-ratio: 1;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface-raised);
    box-shadow: var(--shadow-inset);
    opacity: 0.8;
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

  .left {
    font-size: var(--font-size-small);
  }

  button {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--gradient-bar);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  button:hover {
    border-color: var(--color-accent);
  }

  button:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 1px;
  }

</style>
