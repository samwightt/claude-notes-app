<script lang="ts">
  import { goto } from "$app/navigation";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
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

  function move(delta: number) {
    if (images.length === 0) return;
    const active = list?.contains(document.activeElement)
      ? [...list.querySelectorAll("a")].indexOf(document.activeElement as HTMLAnchorElement)
      : selected;
    const next = Math.min(images.length - 1, Math.max(0, active < 0 && delta < 0 ? 0 : active + delta));
    selected = next;
    list?.querySelectorAll("a")[next]?.focus();
  }

  useActions(() => [
    {
      id: "grid.next",
      label: "Next image",
      keys: [arrowAndVim.down[0], arrowAndVim.down[1]],
      run: () => move(1),
      repeat: true,
    },
    {
      id: "grid.previous",
      label: "Previous image",
      keys: [arrowAndVim.up[0], arrowAndVim.up[1]],
      run: () => move(-1),
      repeat: true,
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
      keys: arrowAndVim.left,
      run: () => void goto(pageHref(page - 1)),
      enabled: () => page > 1,
    },
    {
      id: "grid.older",
      label: "Older page",
      keys: arrowAndVim.right,
      run: () => void goto(pageHref(page + 1)),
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
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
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
    transition: border-color var(--duration-fast) var(--ease);
  }

  a:hover {
    border-color: var(--color-accent);
  }

  a:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: 1px;
  }

  @media (max-width: 480px) {
    ul {
      grid-template-columns: repeat(auto-fill, minmax(80px, 1fr));
    }
  }
</style>
