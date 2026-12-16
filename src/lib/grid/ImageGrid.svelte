<script lang="ts">
  import { goto } from "$app/navigation";
  import { tick, untrack } from "svelte";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { columnCount, landingIndex, step, type Direction, type Landing } from "./navigation.js";
  import { setTrashed } from "#lib/trash/client.js";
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

  let landing: Landing | null = null;
  let turning = false;

  function turn(target: number, arrival: Landing | null) {
    if (turning) return;
    turning = true;
    landing = arrival;
    void Promise.resolve(goto(pageHref(target))).finally(async () => {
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
    void images;
    untrack(() => {
      if (!landing || !list || images.length === 0) return;
      select(landingIndex(landing, images.length, columnCount(list)));
      landing = null;
    });
  });

  function move(direction: Direction) {
    if (images.length === 0 || !list) return;
    const result = step(currentIndex(), direction, columnCount(list), images.length);
    if (result.page === "newer") return newer(result.landing);
    if (result.page === "older") return older(result.landing);
    select(result.index);
  }

  useActions(() => [
    {
      id: "grid.left",
      label: "Move left (newer page at the first image)",
      keys: arrowAndVim.left,
      run: () => move("left"),
      repeat: true,
    },
    {
      id: "grid.right",
      label: "Move right (older page at the last image)",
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
      id: "grid.trash",
      label: "Move selected image to trash",
      keys: ["Delete"],
      run: () => {
        const image = images[selected];
        if (image) void setTrashed(image.id, true);
      },
      enabled: () =>
        selected >= 0 &&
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
