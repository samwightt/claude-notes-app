<script lang="ts">
  import Uploader from "#lib/upload/Uploader.svelte";
  import ImageGrid from "#lib/grid/ImageGrid.svelte";
  import Pagination from "#lib/grid/Pagination.svelte";
  import EmptyLibrary from "#lib/upload/EmptyLibrary.svelte";
  import NoteComposer from "#lib/notes/NoteComposer.svelte";
  import { countLabel } from "#lib/grid/count-label.js";
  import AddLink from "#lib/links/AddLink.svelte";
  import LinkList from "#lib/links/LinkList.svelte";
  import { invalidateAll } from "$app/navigation";

  let { data } = $props();
  let uploader = $state<ReturnType<typeof Uploader>>();
  let dragging = $state(false);
  const empty = $derived(data.items.length === 0 && data.links.length === 0);
</script>

{#snippet addLink()}
  <AddLink onsaved={invalidateAll} />
{/snippet}

<Uploader bind:this={uploader} bind:dragging overlay={!empty} toolbar={!empty}>
  {@render addLink()}
</Uploader>

<div class="compose"><NoteComposer /></div>

<section class="panel" data-wide>
  <h2>
    Library
    {#if data.total > 0}
      <span class="count">{countLabel(data.counts)}</span>
    {/if}
  </h2>
  {#if empty}
    <EmptyLibrary {dragging} onchoose={() => uploader?.choose()}>
      {@render addLink()}
    </EmptyLibrary>
  {:else}
    <LinkList links={data.links} />
    {#if data.items.length > 0}
      <ImageGrid items={data.items} page={data.page} pages={data.pages} />
      <Pagination page={data.page} pages={data.pages} />
    {/if}
  {/if}
</section>

<style>
  .compose {
    margin-bottom: var(--space-2);
  }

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
</style>
