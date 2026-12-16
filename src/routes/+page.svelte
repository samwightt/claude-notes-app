<script lang="ts">
  import Uploader from "#lib/upload/Uploader.svelte";
  import ImageGrid from "#lib/grid/ImageGrid.svelte";
  import Pagination from "#lib/grid/Pagination.svelte";
  import EmptyLibrary from "#lib/upload/EmptyLibrary.svelte";
  import NoteComposer from "#lib/notes/NoteComposer.svelte";
  import { rangeLabel } from "#lib/grid/count-label.js";
  import { PAGE_SIZE } from "#lib/grid/pagination.js";
  import AddLink from "#lib/links/AddLink.svelte";
  import { invalidateAll } from "$app/navigation";

  let { data } = $props();
  let uploader = $state<ReturnType<typeof Uploader>>();
  let dragging = $state(false);
  const empty = $derived(data.items.length === 0);
</script>

{#snippet addLink()}
  <AddLink onsaved={invalidateAll} />
{/snippet}

<Uploader bind:this={uploader} bind:dragging overlay={!empty} toolbar={false} />

<section class="panel" data-wide>
  <h2>
    <span class="title">
      Library
      {#if data.total > 0}
        <span class="count">{rangeLabel(data.counts, data.page, PAGE_SIZE)}</span>
      {/if}
    </span>
    {#if !empty}
      <span class="tools">
        <span class="hint">or paste, or drop files anywhere on the page</span>
        <button type="button" onclick={() => uploader?.choose()}>Upload images</button>
      </span>
    {/if}
  </h2>
  <div class="actions">
    {#if !empty}
      {@render addLink()}
    {/if}
    <NoteComposer />
  </div>
  {#if empty}
    <EmptyLibrary {dragging} onchoose={() => uploader?.choose()}>
      {@render addLink()}
    </EmptyLibrary>
  {:else}
    <ImageGrid items={data.items} page={data.page} pages={data.pages} />
    <Pagination page={data.page} pages={data.pages} />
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
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    flex-wrap: wrap;
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
    font-size: var(--font-size);
  }

  .title {
    display: flex;
    gap: var(--space-2);
    align-items: baseline;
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

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    gap: var(--space-2);
    padding: var(--space-2);
    border-bottom: 1px solid var(--color-border);
  }

  @media (pointer: coarse) {
    .hint {
      display: none;
    }
  }
</style>
