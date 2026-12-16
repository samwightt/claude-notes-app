<script lang="ts">
  import Uploader from "#lib/upload/Uploader.svelte";
  import ImageGrid from "#lib/grid/ImageGrid.svelte";
  import LibraryHeader from "#lib/grid/LibraryHeader.svelte";
  import Pagination from "#lib/grid/Pagination.svelte";
  import EmptyLibrary from "#lib/upload/EmptyLibrary.svelte";
  import NoteComposer from "#lib/notes/NoteComposer.svelte";
  import { rangeLabel } from "#lib/grid/count-label.js";
  import { PAGE_SIZE } from "#lib/grid/pagination.js";
  import AddLink from "#lib/links/AddLink.svelte";
  import DateFilterBar from "#lib/grid/DateFilterBar.svelte";
  import { goto, invalidateAll } from "$app/navigation";

  let { data } = $props();
  let uploader = $state<ReturnType<typeof Uploader>>();
  let dragging = $state(false);
  const empty = $derived(data.total === 0 && !data.dateQuery);
  const noMatches = $derived(data.total === 0 && !!data.dateQuery);
</script>

{#snippet addLink()}
  <AddLink onsaved={invalidateAll} />
{/snippet}

<Uploader bind:this={uploader} bind:dragging overlay={!empty} />

<section class="panel" data-wide>
  <LibraryHeader
    label={data.total > 0 ? rangeLabel(data.counts, data.page, PAGE_SIZE) : undefined}
    onupload={empty ? undefined : () => uploader?.choose()}
  />
  <div class="actions">
    {#if !empty}
      {@render addLink()}
    {/if}
    <NoteComposer />
  </div>
  {#if !empty}
    <DateFilterBar query={data.dateQuery} onchange={(href) => void goto(href, { reset: false })} />
  {/if}
  {#if noMatches}
    <p class="none" role="status">No items match this date filter.</p>
  {:else if empty}
    <EmptyLibrary {dragging} onchoose={() => uploader?.choose()}>
      {@render addLink()}
    </EmptyLibrary>
  {:else}
    <ImageGrid items={data.items} page={data.page} pages={data.pages} query={data.dateQuery} />
    <Pagination page={data.page} pages={data.pages} query={data.dateQuery} />
  {/if}
</section>

<style>
  .panel {
    margin-bottom: var(--space-5);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    gap: var(--space-2);
    padding: var(--space-2);
    border-bottom: 1px solid var(--color-border);
  }

  .none {
    margin: 0;
    padding: var(--space-4);
    color: var(--color-text-muted);
    text-align: center;
  }
</style>
