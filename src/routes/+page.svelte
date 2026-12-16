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

{#snippet switcher()}
  <ViewSwitch {view} onchange={setView} />
{/snippet}

{#snippet addLink()}
  <AddLink onsaved={invalidateAll} />
{/snippet}

<Uploader bind:this={uploader} bind:dragging overlay={!empty} />

<section class="panel" data-wide>
  <LibraryHeader
    label={data.total > 0 ? rangeLabel(data.counts, data.page, PAGE_SIZE) : undefined}
    onupload={empty ? undefined : () => uploader?.choose()}
    switcher={empty ? undefined : switcher}
  />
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
    <ImageGrid items={data.items} page={data.page} pages={data.pages} {view} />
    <Pagination page={data.page} pages={data.pages} />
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

</style>
