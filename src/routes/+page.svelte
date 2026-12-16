<script lang="ts">
  import Uploader from "#lib/upload/Uploader.svelte";
  import ImageGrid from "#lib/grid/ImageGrid.svelte";
  import LibraryHeader from "#lib/grid/LibraryHeader.svelte";
  import TagFilter from "#lib/grid/TagFilter.svelte";
  import Pagination from "#lib/grid/Pagination.svelte";
  import EmptyLibrary from "#lib/upload/EmptyLibrary.svelte";
  import NoteComposer from "#lib/notes/NoteComposer.svelte";
  import DateFilterBar from "#lib/grid/DateFilterBar.svelte";
  import { hasDateRange } from "#lib/grid/date-filter.js";
  import { rangeLabel } from "#lib/grid/count-label.js";
  import { PAGE_SIZE } from "#lib/grid/pagination.js";
  import AddLink from "#lib/links/AddLink.svelte";
  import { untrack } from "svelte";
  import { goto, invalidateAll } from "$app/navigation";
  import ViewSwitch from "#lib/grid/ViewSwitch.svelte";
  import { nextBoardView, type BoardView } from "#lib/grid/board-view.js";
  import { saveBoardView } from "#lib/grid/view-client.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";

  let { data } = $props();
  let uploader = $state<ReturnType<typeof Uploader>>();
  let dragging = $state(false);
  let density = $state(untrack(() => data.density));
  let serverDensity = untrack(() => data.density);
  $effect(() => {
    const next = data.density;
    if (next === serverDensity) return;
    serverDensity = next;
    density = next;
  });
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
  const ranged = $derived(hasDateRange(new URLSearchParams(data.query)));
  const filtered = $derived(ranged || !!data.tag || !!data.search);
  const empty = $derived(data.total === 0 && !filtered);
  const noMatchMessage = $derived(
    data.search
      ? `No results for “${data.search}”.`
      : ranged
      ? data.tag
        ? "No items match these filters."
        : "No items match this date filter."
      : `Nothing is tagged “${data.tag}”.`,
  );
</script>

{#snippet switcher()}
  <ViewSwitch {view} onchange={setView} />
{/snippet}

<Uploader bind:this={uploader} bind:dragging overlay={!empty} />

<section class="panel" data-wide data-density={density}>
  <LibraryHeader
    label={data.total === 0
      ? undefined
      : data.search
        ? `${data.total} ${data.total === 1 ? "result" : "results"} for “${data.search}”`
        : rangeLabel(data.counts, data.page, PAGE_SIZE)}
    onupload={empty ? undefined : () => uploader?.choose()}
    switcher={empty ? undefined : switcher}
    bind:density
  >
    {#snippet actions()}
      <AddLink onsaved={invalidateAll} />
      <NoteComposer />
    {/snippet}
  </LibraryHeader>
  <div class="filters">
    {#if !data.search}
      <TagFilter tags={data.tags} active={data.tag} query={data.query} />
    {/if}
    {#if !empty && !data.search}
      <DateFilterBar query={data.query} onchange={(href) => void goto(href, { reset: false })} />
    {/if}
  </div>
  {#if empty}
    <EmptyLibrary {dragging} onchoose={() => uploader?.choose()} />
  {:else if data.items.length === 0}
    <p class="none" role="status">{noMatchMessage}</p>
  {:else}
    <ImageGrid
      items={data.items}
      page={data.page}
      pages={data.pages}
      query={data.query}
      {view}
      knownTags={data.suggestions}
    />
    <Pagination page={data.page} pages={data.pages} query={data.query} />
  {/if}
</section>

<style>
  .panel {
    margin-bottom: var(--space-5);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  .none {
    margin: 0;
    padding: var(--space-3) var(--space-2);
    color: var(--color-text-muted);
  }

  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--space-2);
    border-bottom: 1px solid var(--color-border);
    background: var(--color-surface-raised);
  }

  .filters:not(:has(nav, .bar)) {
    display: none;
  }

  .none {
    margin: 0;
    padding: var(--space-4);
    color: var(--color-text-muted);
    text-align: center;
  }
</style>
