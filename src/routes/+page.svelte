<script lang="ts">
  import Uploader from "#lib/upload/Uploader.svelte";
  import ImageGrid from "#lib/grid/ImageGrid.svelte";
  import Pagination from "#lib/grid/Pagination.svelte";
  import EmptyLibrary from "#lib/upload/EmptyLibrary.svelte";
  import NoteComposer from "#lib/notes/NoteComposer.svelte";
  import { countLabel } from "#lib/grid/count-label.js";
  import AddLink from "#lib/links/AddLink.svelte";
  import { invalidateAll } from "$app/navigation";
  import ViewSwitch from "#lib/grid/ViewSwitch.svelte";
  import { nextBoardView, type BoardView } from "#lib/grid/board-view.js";
  import { saveBoardView } from "#lib/grid/view-client.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";

  let { data } = $props();
  let uploader = $state<ReturnType<typeof Uploader>>();
  let dragging = $state(false);
  const empty = $derived(data.items.length === 0);
  let chosen = $state<BoardView | null>(null);
  const view = $derived(chosen ?? data.boardView);

  $effect.pre(() => {
    void data.boardView;
    chosen = null;
  });

  async function setView(next: BoardView) {
    const previous = view;
    chosen = next;
    if (!(await saveBoardView(next))) {
      if (chosen === next) chosen = previous;
      toasts.error("Could not save the view");
    }
  }

  useActions(() => [
    {
      id: "board.view.toggle",
      label: "Switch between grid and table view",
      keys: ["v"],
      run: () => setView(nextBoardView(view)),
      enabled: () => !empty,
    },
  ]);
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
    <span class="tools">
      {#if data.total > 0}
        <span class="count">{countLabel(data.counts)}</span>
      {/if}
      {#if !empty}
        <ViewSwitch {view} onchange={setView} />
      {/if}
    </span>
  </h2>
  {#if empty}
    <EmptyLibrary {dragging} onchoose={() => uploader?.choose()}>
      {@render addLink()}
    </EmptyLibrary>
  {:else}
    <ImageGrid items={data.items} page={data.page} pages={data.pages} {view} />
    <Pagination page={data.page} pages={data.pages} />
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

  .tools {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  .count {
    font-weight: normal;
    color: var(--color-text-muted);
  }
</style>
