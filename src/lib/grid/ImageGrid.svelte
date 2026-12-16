<script lang="ts">
  import { goto } from "$app/navigation";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { columnCount, step, type Direction } from "./navigation.js";
  import { pageHref } from "./pagination.js";
  import Thumbnail from "./Thumbnail.svelte";

  type GridImage = { id: string; name: string | null };
  let {
    images,
    page,
    pages,
  }: { images: GridImage[]; page: number; pages: number } = $props();

  let list = $state<HTMLUListElement>();
  let selected = $state(-1);

  $effect.pre(() => {
    void page;
    selected = -1;
  });

  function currentIndex() {
    if (!list?.contains(document.activeElement)) return selected;
    return [...list.querySelectorAll("a")].indexOf(document.activeElement as HTMLAnchorElement);
  }

  function select(index: number) {
    selected = index;
    list?.querySelectorAll("a")[index]?.focus();
  }

  function newer() {
    if (page > 1) void goto(pageHref(page - 1));
  }

  function older() {
    if (page < pages) void goto(pageHref(page + 1));
  }

  function move(direction: Direction) {
    if (images.length === 0 || !list) return;
    const result = step(currentIndex(), direction, columnCount(list), images.length);
    if (result.page === "newer") return newer();
    if (result.page === "older") return older();
    select(result.index);
  }

  useActions(() => [
    {
      id: "grid.left",
      label: "Move left (previous page at the first image)",
      keys: arrowAndVim.left,
      run: () => move("left"),
      repeat: true,
    },
    {
      id: "grid.right",
      label: "Move right (next page at the last image)",
      keys: arrowAndVim.right,
      run: () => move("right"),
      repeat: true,
    },
    {
      id: "grid.up",
      label: "Move up a row",
      keys: arrowAndVim.up,
      run: () => move("up"),
      repeat: true,
    },
    {
      id: "grid.down",
      label: "Move down a row",
      keys: arrowAndVim.down,
      run: () => move("down"),
      repeat: true,
    },
    {
      id: "grid.first",
      label: "First image",
      keys: ["Home"],
      run: () => select(0),
      enabled: () => images.length > 0,
    },
    {
      id: "grid.last",
      label: "Last image",
      keys: ["End"],
      run: () => select(images.length - 1),
      enabled: () => images.length > 0,
    },
    {
      id: "grid.open",
      label: "Open selected image",
      keys: ["Enter"],
      run: () => {
        const image = images[selected];
        if (image) void goto(`/items/${image.id}`);
      },
      enabled: () =>
        selected >= 0 &&
        (document.activeElement === document.body || !!list?.contains(document.activeElement)),
    },
    {
      id: "grid.newer",
      label: "Newer page",
      keys: ["PageUp"],
      run: newer,
      enabled: () => page > 1,
    },
    {
      id: "grid.older",
      label: "Older page",
      keys: ["PageDown"],
      run: older,
      enabled: () => page < pages,
    },
  ]);
</script>

<ul bind:this={list}>
  {#each images as image, index (image.id)}
    <li>
      <a
        href={`/items/${image.id}`}
        aria-label={image.name ?? "Image"}
        onfocus={() => (selected = index)}
      >
        <Thumbnail id={image.id} retry={images} />
      </a>
    </li>
  {/each}
</ul>

<style>
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--tile-min), 1fr));
    gap: var(--space-1);
    margin: 0;
    padding: var(--space-2);
    list-style: none;
  }

  a {
    display: block;
    aspect-ratio: 1;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface-raised);
    box-shadow: var(--shadow-inset);
  }

  a:hover {
    border-color: var(--color-accent);
    transition: border-color var(--duration-fast) var(--ease);
  }

  a:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 1px;
  }
</style>
