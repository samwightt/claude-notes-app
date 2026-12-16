<script lang="ts">
  import { goto } from "$app/navigation";
  import { tick, untrack } from "svelte";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { columnCount, landingIndex, step, type Direction, type Landing } from "./navigation.js";
  import { setTrashed } from "#lib/trash/client.js";
  import { pageHref } from "./pagination.js";
  import type { BoardView } from "./board-view.js";
  import Thumbnail from "./Thumbnail.svelte";
  import LinkTile from "#lib/links/LinkTile.svelte";
  import type { LinkTileItem } from "#lib/links/tile.js";

  type GridItem =
    | {
      id: string;
      kind: "image";
      name: string | null;
      thumbnailFailed?: boolean;
      createdAt?: string;
    }
    | { id: string; kind: "note"; name: string; excerpt: string; createdAt?: string }
    | ({ kind: "link"; createdAt?: string } & LinkTileItem);
  let {
    items,
    page,
    pages,
    query = "",
    view = "grid",
  }: { items: GridItem[]; page: number; pages: number; query?: string; view?: BoardView } = $props();

  const kindLabels = { image: "Image", note: "Note", link: "Link" } as const;
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

  function title(item: GridItem) {
    if (item.kind === "link") return item.title ?? item.host;
    return item.name ?? "Untitled image";
  }

  function created(item: GridItem) {
    return item.createdAt ? dateFormat.format(new Date(item.createdAt)) : "";
  }

  function linkLabel(item: LinkTileItem) {
    const name = item.title ?? item.host;
    if (item.status === "pending") return `${name}, preview pending`;
    if (item.status === "failed") return `${name}, preview unavailable`;
    return name;
  }

  let list = $state<HTMLUListElement>();
  let selected = $state(-1);

  $effect.pre(() => {
    void page;
    selected = -1;
  });

  const columns = () => (view === "table" || !list ? 1 : columnCount(list));

  function currentIndex() {
    if (!list?.contains(document.activeElement)) return selected;
    return [...tiles()].indexOf(document.activeElement as HTMLAnchorElement);
  }

  function tiles() {
    return list?.querySelectorAll<HTMLAnchorElement>("a[data-tile]") ?? [];
  }

  function select(index: number) {
    selected = index;
    tiles()[index]?.focus();
  }

  let landing: Landing | null = null;
  let turning = false;

  function turn(target: number, arrival: Landing | null) {
    if (turning) return;
    turning = true;
    landing = arrival;
    void Promise.resolve(goto(pageHref(target, new URLSearchParams(query)))).finally(async () => {
      turning = false;
      await tick();
      landing = null;
    });
  }

  function newer(arrival: Landing | null = null) {
    if (page > 1) turn(page - 1, arrival);
  }

  function older(arrival: Landing | null = null) {
    if (page < pages) turn(page + 1, arrival);
  }

  $effect(() => {
    void page;
    void items;
    untrack(() => {
      if (!landing || !list || items.length === 0) return;
      select(landingIndex(landing, items.length, columns()));
      landing = null;
    });
  });

  function move(direction: Direction) {
    if (items.length === 0 || !list) return;
    const result = step(currentIndex(), direction, columns(), items.length);
    if (result.page === "newer") return newer(result.landing);
    if (result.page === "older") return older(result.landing);
    select(result.index);
  }

  useActions(() => [
    {
      id: "grid.left",
      label: "Move left (newer page at the first item)",
      keys: arrowAndVim.left,
      run: () => move("left"),
      repeat: true,
    },
    {
      id: "grid.right",
      label: "Move right (older page at the last item)",
      keys: arrowAndVim.right,
      run: () => move("right"),
      repeat: true,
    },
    {
      id: "grid.up",
      label: "Move up a row (newer page from the top row)",
      keys: arrowAndVim.up,
      run: () => move("up"),
      repeat: true,
    },
    {
      id: "grid.down",
      label: "Move down a row (older page from the bottom row)",
      keys: arrowAndVim.down,
      run: () => move("down"),
      repeat: true,
    },
    {
      id: "grid.first",
      label: "First item",
      keys: ["Home"],
      run: () => select(0),
      enabled: () => items.length > 0,
    },
    {
      id: "grid.last",
      label: "Last item",
      keys: ["End"],
      run: () => select(items.length - 1),
      enabled: () => items.length > 0,
    },
    {
      id: "grid.open",
      label: "Open selected item",
      keys: ["Enter"],
      run: () => {
        const item = items[selected];
        if (item) void goto(`/items/${item.id}`);
      },
      enabled: () =>
        selected >= 0 &&
        (document.activeElement === document.body || !!list?.contains(document.activeElement)),
    },
    {
      id: "grid.trash",
      label: "Move selected item to trash",
      keys: ["Delete"],
      run: () => {
        const image = items[selected];
        if (image) void setTrashed(image.id, true);
      },
      enabled: () =>
        selected >= 0 &&
        (document.activeElement === document.body || !!list?.contains(document.activeElement)),
    },
    {
      id: "grid.open-original",
      label: "Open selected link in a new tab",
      keys: ["o"],
      run: () => {
        const item = items[selected];
        if (item?.kind === "link") window.open(item.url, "_blank", "noopener,noreferrer");
      },
      enabled: () =>
        items[selected]?.kind === "link" &&
        (document.activeElement === document.body || !!list?.contains(document.activeElement)),
    },
    {
      id: "grid.newer",
      label: "Newer page",
      keys: ["PageUp"],
      run: () => newer(),
      enabled: () => page > 1,
    },
    {
      id: "grid.older",
      label: "Older page",
      keys: ["PageDown"],
      run: () => older(),
      enabled: () => page < pages,
    },
  ]);
</script>

{#if view === "table"}
  <div class="head" aria-hidden="true">
    <span class="thumb"></span><span class="name">Title</span><span class="col-kind">Kind</span><span
      class="date">Added</span
    >
  </div>
{/if}
<ul bind:this={list} class:table={view === "table"} aria-label="Library">
  {#each items as item, index (item.id)}
    <li>
      {#if item.kind === "link"}
        <a
          data-tile
          href={`/items/${item.id}`}
          class="link"
          data-status={item.status}
          aria-label={linkLabel(item)}
          onfocus={() => (selected = index)}
        >
          {#if view === "table"}
            {@render row(item)}
          {:else}
            <span class="kind" aria-hidden="true">Link</span>
            <LinkTile {item} />
          {/if}
        </a>
        <a
          class="open-original"
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${item.title ?? item.host} in a new tab`}
          title="Open the original page">↗</a
        >
      {:else}
        <a
          data-tile
          href={`/items/${item.id}`}
          class:note={item.kind === "note"}
          aria-label={item.kind === "note" ? undefined : title(item)}
          onfocus={() => (selected = index)}
        >
          {#if view === "table"}
            {@render row(item)}
          {:else if item.kind === "note"}
            <span class="kind">Note</span>
            <span class="note-title">{item.name}</span>
            {#if item.excerpt}<span class="excerpt">{item.excerpt}</span>{/if}
          {:else}
            <Thumbnail id={item.id} retry={items} failed={item.thumbnailFailed ?? false} />
          {/if}
        </a>
      {/if}
    </li>
  {/each}
</ul>

{#snippet row(item: GridItem)}
  <span class="thumb">
    {#if item.kind === "image"}
      <Thumbnail id={item.id} retry={items} failed={item.thumbnailFailed ?? false} />
    {:else}
      <span class="glyph" aria-hidden="true">{item.kind === "note" ? "¶" : "↗"}</span>
    {/if}
  </span>
  <span class="name">{title(item)}</span>
  <span class="col-kind">{kindLabels[item.kind]}</span>
  <span class="date">{created(item)}</span>
{/snippet}

<style>
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--tile-min), 1fr));
    gap: var(--space-1);
    margin: 0;
    padding: var(--space-2);
    list-style: none;
  }

  li {
    position: relative;
  }

  ul.table {
    display: flex;
    grid-template-columns: none;
    flex-direction: column;
    gap: 0;
    padding: 0;
  }

  .head,
  ul.table a:not(.open-original) {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr) 56px 96px;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
  }

  .head {
    border-bottom: 1px solid var(--color-border);
    background: var(--gradient-bar);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
  }

  ul.table a:not(.open-original) {
    aspect-ratio: auto;
    min-height: 48px;
    border-width: 0 0 1px;
    border-radius: 0;
    box-shadow: none;
    background: none;
    color: var(--color-text);
    text-decoration: none;
  }

  ul.table a.note::after {
    display: none;
  }

  ul.table .thumb {
    display: grid;
    width: 40px;
    height: 40px;
    place-items: center;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface-raised);
  }

  .glyph {
    color: var(--color-text-muted);
    font-size: var(--font-size-large);
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .col-kind,
  .date {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    white-space: nowrap;
  }

  ul.table a:not(.open-original):hover,
  ul.table a:not(.open-original):focus-visible {
    background: var(--color-surface-raised);
  }

  ul.table .open-original {
    top: 50%;
    right: calc(96px + var(--space-4));
    transform: translateY(-50%);
  }

  @media (max-width: 480px) {
    .head .col-kind,
    .head .date,
    ul.table .col-kind,
    ul.table .date {
      display: none;
    }

    .head,
    ul.table a:not(.open-original) {
      grid-template-columns: 48px minmax(0, 1fr);
    }

    ul.table .open-original {
      right: var(--space-2);
    }
  }

  a:not(.open-original) {
    display: block;
    aspect-ratio: 1;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface-raised);
    box-shadow: var(--shadow-inset);
  }

  .open-original {
    position: absolute;
    top: var(--space-1);
    right: var(--space-1);
    display: grid;
    min-width: var(--space-4);
    height: var(--space-4);
    place-items: center;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    color: var(--color-text);
    text-decoration: none;
    opacity: 0;
  }

  li:hover .open-original,
  .open-original:focus-visible {
    opacity: 1;
  }

  @media (pointer: coarse) {
    .open-original {
      opacity: 1;
    }
  }

  a.note {
    position: relative;
    box-sizing: border-box;
    container-type: size;
    padding: var(--space-4) var(--space-2) var(--space-2);
    background: var(--gradient-bar);
    color: var(--color-text);
    text-decoration: none;
  }

  a.link {
    position: relative;
    display: flex;
    flex-direction: column;
    color: var(--color-text);
    text-decoration: none;
  }

  .kind {
    position: absolute;
    top: var(--space-1);
    left: var(--space-1);
    z-index: 1;
    padding: 0 var(--space-1);
    border-radius: var(--radius);
    background: var(--color-surface);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    letter-spacing: 0.04em;
    line-height: 1.5;
    text-transform: uppercase;
    opacity: 0.85;
    pointer-events: none;
  }

  .note-title {
    display: block;
    margin-bottom: var(--space-1);
    overflow: hidden;
    font-size: var(--font-size);
    font-weight: bold;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .excerpt {
    display: -webkit-box;
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    line-height: 1.35;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
    -webkit-box-orient: vertical;
    line-clamp: 5;
    -webkit-line-clamp: 5;
  }

  @container (min-height: 180px) {
    .excerpt {
      line-clamp: 10;
      -webkit-line-clamp: 10;
    }
  }

  a:hover {
    border-color: var(--color-accent);
    transition: border-color var(--duration-fast) var(--ease);
  }

  a:hover :global(img) {
    filter: brightness(var(--tile-hover-brightness));
  }

  a:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
</style>
