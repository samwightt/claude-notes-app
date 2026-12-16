<script lang="ts">
  import { goto } from "$app/navigation";
  import { tick, untrack } from "svelte";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { landingIndex, step, type Direction, type Landing } from "./navigation.js";
  import { setTrashed } from "#lib/trash/client.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";
  import { groupImages, tagMany, trashMany } from "./bulk.js";
  import { longPress } from "./long-press.js";
  import { createSelection } from "./selection.svelte.js";
  import SelectionBar from "./SelectionBar.svelte";
  import TileActions from "./TileActions.svelte";
  import { pageHref } from "./pagination.js";
  import type { BoardView } from "./board-view.js";
  import { stepRows, tileRatio, type Rect } from "./justify.js";
  import Thumbnail from "./Thumbnail.svelte";
  import LinkTile from "#lib/links/LinkTile.svelte";
  import type { LinkTileItem } from "#lib/links/tile.js";
  import type { BoardItem } from "./board-item.js";

  let {
    items,
    page,
    pages,
    query = "",
    knownTags = [],
    view = "grid",
  }: {
    items: BoardItem[];
    page: number;
    pages: number;
    query?: string;
    knownTags?: string[];
    view?: BoardView;
  } = $props();

  const kindLabels = { image: "Image", note: "Note", link: "Link", set: "Group" } as const;
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

  function title(item: BoardItem) {
    if (item.kind === "link") return item.title ?? item.host;
    if (item.kind === "set") return `${item.name} (${item.count})`;
    return item.name ?? "Untitled image";
  }

  function created(item: BoardItem) {
    return item.createdAt ? dateFormat.format(new Date(item.createdAt)) : "";
  }

  const selection = createSelection();
  let tagging = $state(false);
  let pressed = $state<string | null>(null);

  $effect(() => {
    if (selection.size === 0) tagging = false;
  });

  $effect(() => {
    selection.retain(items.map((item) => item.id));
    if (pressed && !items.some((item) => item.id === pressed)) pressed = null;
  });

  const tileName = (item: BoardItem) =>
    item.kind === "link"
      ? (item.title ?? item.host)
      : item.kind === "note"
        ? item.name
        : (item.name ?? "Image");
  const isImage = (id: string) => items.find((item) => item.id === id)?.kind === "image";
  const selectedImages = $derived(selection.ids.filter(isImage));
  const targets = (id: string) => (selection.has(id) ? selection.ids : [id]);

  async function trash(ids: string[]) {
    const done = ids.length === 1 ? await setTrashed(ids[0], true) : await trashMany(ids);
    if (done) selection.clear();
  }

  async function tag(name: string) {
    if (await tagMany(selection.ids, name)) selection.clear();
  }

  async function group(ids: string[]) {
    if (ids.length < 2) {
      toasts.error("Select at least two images to group them");
      return;
    }
    if (await groupImages(ids)) selection.clear();
  }

  function groupWith(id: string) {
    const ids = [...selectedImages.filter((other) => other !== id), id];
    if (ids.length < 2) {
      selection.add(id);
      toasts.success("Select the images to group with this one, then press Group");
      return;
    }
    void group(ids);
  }

  function startTagging(id: string) {
    selection.add(id);
    tagging = true;
  }

  function linkLabel(item: LinkTileItem) {
    const name = item.title ?? item.host;
    if (item.status === "pending") return `${name}, preview pending`;
    if (item.status === "failed") return `${name}, preview unavailable`;
    return name;
  }

  function groupLabel(item: Extract<BoardItem, { kind: "set" }>) {
    return `${item.name}, ${item.count} ${item.count === 1 ? "image" : "images"}`;
  }

  let list = $state<HTMLUListElement>();
  let selected = $state(-1);

  $effect.pre(() => {
    void page;
    selected = -1;
  });


  function currentIndex() {
    if (!list?.contains(document.activeElement)) return selected;
    const tile = document.activeElement?.closest("li")?.querySelector("a[data-tile]");
    return [...tiles()].indexOf(tile as HTMLAnchorElement);
  }

  function tiles() {
    return list?.querySelectorAll<HTMLAnchorElement>("a[data-tile]") ?? [];
  }

  function tileRects(): Rect[] {
    return [...tiles()].map((tile) => {
      const { left, top, width, height } = (tile.closest("li") ?? tile).getBoundingClientRect();
      return { left, top, width, height };
    });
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
      select(landingIndex(landing, items.length, 1));
      landing = null;
    });
  });

  function move(direction: Direction) {
    if (items.length === 0 || !list) return;
    const result =
      view === "table"
        ? step(currentIndex(), direction, 1, items.length)
        : stepRows(tileRects(), currentIndex(), direction);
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
        if (image && image.kind !== "set") void trash(targets(image.id));
        else if (selection.size > 0) void trash(selection.ids);
      },
      enabled: () =>
        (selection.size > 0 || selected >= 0) &&
        (document.activeElement === document.body || !!list?.contains(document.activeElement)),
    },
    {
      id: "grid.select",
      label: "Select or unselect the current item",
      keys: ["x"],
      run: () => {
        const item = items[selected];
        if (item) selection.toggle(item.id);
      },
      enabled: () =>
        (selection.size > 0 || selected >= 0) &&
        (document.activeElement === document.body || !!list?.contains(document.activeElement)),
    },
    {
      id: "grid.tag",
      label: "Tag the selection (or the current item)",
      keys: ["t"],
      run: () => {
        const item = items[selected];
        if (selection.size === 0 && item) selection.add(item.id);
        tagging = true;
      },
      enabled: () =>
        (selection.size > 0 || selected >= 0) &&
        (document.activeElement === document.body || !!list?.contains(document.activeElement)),
    },
    {
      id: "grid.group",
      label: "Group the selected images",
      keys: ["g"],
      run: () => void group(selectedImages),
      enabled: () => selectedImages.length > 1,
    },
    {
      id: "grid.clear-selection",
      label: "Clear the selection",
      keys: ["Escape"],
      run: () => {
        selection.clear();
        tagging = false;
      },
      enabled: () => selection.size > 0 && !tagging,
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

<SelectionBar
  count={selection.size}
  groupable={selectedImages.length > 1}
  {knownTags}
  bind:tagging
  ontag={tag}
  ontrash={() => void trash(selection.ids)}
  ongroup={() => void group(selectedImages)}
  onclear={() => {
    selection.clear();
    tagging = false;
  }}
/>

{#if view === "table"}
  <div class="head" aria-hidden="true">
    <span class="thumb"></span><span class="name">Title</span><span class="col-kind">Kind</span><span
      class="date">Added</span
    >
  </div>
{/if}
<ul
  bind:this={list}
  class:table={view === "table"}
  class:justified={view === "grid"}
  aria-label="Library"
>
  {#each items as item, index (item.id)}
    <li
      class:selected={selection.has(item.id)}
      class:pressed={pressed === item.id}
      style:--ratio={view === "grid" ? tileRatio(item) : undefined}
      onfocusin={() => (selected = index)}
      {@attach longPress(() => (pressed = item.id))}
    >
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
          class:set={item.kind === "set"}
          aria-label={item.kind === "note"
            ? undefined
            : item.kind === "set"
              ? groupLabel(item)
              : title(item)}
          onfocus={() => (selected = index)}
        >
          {#if view === "table"}
            {@render row(item)}
          {:else if item.kind === "note"}
            <span class="kind">Note</span>
            <span class="note-title">{item.name}</span>
            {#if item.excerpt}<span class="excerpt">{item.excerpt}</span>{/if}
          {:else if item.kind === "set"}
            {#if item.coverId}
              <Thumbnail id={item.coverId} retry={items} failed={item.thumbnailFailed ?? false} />
            {/if}
            <span class="count" aria-hidden="true">{item.count}</span>
          {:else}
            <Thumbnail id={item.id} retry={items} failed={item.thumbnailFailed ?? false} />
          {/if}
        </a>
      {/if}
      {#if item.kind !== "set"}
        <TileActions
          name={tileName(item)}
          selected={selection.has(item.id)}
          groupable={item.kind === "image"}
          ontoggle={() => selection.toggle(item.id)}
          ontrash={() => void trash(targets(item.id))}
          ontag={() => startTagging(item.id)}
          ongroup={() => groupWith(item.id)}
        />
      {/if}
    </li>
  {/each}
</ul>

{#snippet row(item: BoardItem)}
  <span class="thumb">
    {#if item.kind === "image"}
      <Thumbnail id={item.id} retry={items} failed={item.thumbnailFailed ?? false} />
    {:else if item.kind === "set" && item.coverId}
      <Thumbnail id={item.coverId} retry={items} failed={item.thumbnailFailed ?? false} />
    {:else}
      <span class="glyph" aria-hidden="true">{item.kind === "note" ? "¶" : item.kind === "set" ? "▤" : "↗"}</span>
    {/if}
  </span>
  <span class="name">{title(item)}</span>
  <span class="col-kind">{kindLabels[item.kind]}</span>
  <span class="date">{created(item)}</span>
{/snippet}

<style>
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(calc(var(--tile-min) * var(--tile-scale)), 1fr));
    gap: var(--space-1);
    margin: 0;
    padding: var(--space-2);
    list-style: none;
  }

  li {
    position: relative;
    -webkit-touch-callout: none;
  }

  li.selected > :global(a:not(.open-original)) {
    border-color: var(--color-accent);
    outline: 2px solid var(--color-accent);
    outline-offset: -2px;
  }

  ul.justified {
    --row-height: calc(var(--tile-min) * var(--tile-scale) * var(--row-height-factor));
    display: flex;
    flex-wrap: wrap;
    grid-template-columns: none;
  }

  ul.justified::after {
    content: "";
    flex-grow: 1000000;
  }

  ul.justified li {
    flex: calc(var(--ratio) * 100) 1 calc(var(--row-height) * var(--ratio));
    aspect-ratio: var(--ratio);
    min-width: 0;
  }

  ul.justified a:not(.open-original) {
    aspect-ratio: auto;
    height: 100%;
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

  ul.table li > :global(.bar) {
    top: 0;
    left: auto;
    flex-wrap: nowrap;
    padding: 0 var(--space-2);
    border-top: 0;
    border-left: 1px solid var(--color-border);
    border-radius: 0;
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

  ul:not(.table) a.set,
  ul.table a.set .thumb {
    filter: drop-shadow(var(--space-1) var(--space-1) 0 var(--color-border));
  }

  a.set {
    position: relative;
    box-shadow:
      var(--shadow-inset),
      calc(var(--space-1) * -0.5) calc(var(--space-1) * -0.5) 0 var(--color-surface-raised);
  }

  .count {
    position: absolute;
    right: var(--space-1);
    bottom: var(--space-1);
    min-width: var(--space-4);
    padding: 0 var(--space-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    color: var(--color-text);
    font-size: var(--font-size-small);
    font-weight: bold;
    line-height: 1.5;
    text-align: center;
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
