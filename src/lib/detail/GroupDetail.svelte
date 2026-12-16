<script lang="ts">
  import { goto } from "$app/navigation";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { useHints } from "#lib/actions/hints.svelte.js";
  import { pageHref } from "#lib/grid/pagination.js";
  import { swipe } from "#lib/gestures/swipe.js";
  import Filmstrip from "./Filmstrip.svelte";
  import ImageMetadata from "./ImageMetadata.svelte";
  import type { GroupDetailData } from "./types.js";

  let { data }: { data: GroupDetailData } = $props();

  const hints = useHints();
  const count = $derived(data.memberIds.length);
  const name = $derived(data.group.title ?? "Untitled group");
  const imageName = $derived(data.item?.title ?? data.item?.originalName ?? "Image");
  const hasPrevious = $derived(data.position > 1);
  const hasNext = $derived(data.position < count);
  const hrefAt = (position: number) => `/items/${data.group.id}?n=${position}`;

  function step(delta: -1 | 1) {
    const target = data.position + delta;
    if (target < 1 || target > count) return;
    void goto(hrefAt(target), { reset: false });
  }

  useActions(() => [
    {
      id: "group.previous",
      label: "Previous image in group",
      keys: arrowAndVim.left,
      enabled: () => hasPrevious,
      run: () => step(-1),
    },
    {
      id: "group.next",
      label: "Next image in group",
      keys: arrowAndVim.right,
      enabled: () => hasNext,
      run: () => step(1),
    },
    {
      id: "detail.back",
      label: "Back to the board",
      keys: ["Escape"],
      run: () => void goto(pageHref(1)),
    },
  ]);
</script>

<svelte:head><title>{name}</title></svelte:head>

<section class="panel" data-wide>
  <header>
    <h2>{name}</h2>
    <nav aria-label="Group navigation">
      <button
        type="button"
        class="secondary"
        disabled={!hasPrevious}
        title={hints.title("group.previous")}
        aria-keyshortcuts={hints.shortcuts("group.previous")}
        onclick={() => step(-1)}>← Previous</button
      >
      <span class="position" aria-live="polite">{data.item ? data.position : 0} / {count}</span>
      <button
        type="button"
        class="secondary"
        disabled={!hasNext}
        title={hints.title("group.next")}
        aria-keyshortcuts={hints.shortcuts("group.next")}
        onclick={() => step(1)}>Next →</button
      >
    </nav>
    <a
      class="button secondary"
      href={pageHref(1)}
      title={hints.title("detail.back")}
      aria-keyshortcuts={hints.shortcuts("detail.back")}>Board</a
    >
  </header>
  <div class="body">
    <div class="main">
      {#if data.item}
        <div class="stage" use:swipe={{ onleft: () => step(1), onright: () => step(-1) }}>
          <img src={`/items/${data.item.id}/display`} alt={imageName} />
        </div>
        <Filmstrip ids={data.memberIds} currentId={data.item.id} hrefFor={(_, i) => hrefAt(i + 1)} />
      {:else}
        <p class="empty">This group has no images yet.</p>
      {/if}
    </div>
    <aside aria-label="Group details">
      {#if data.group.description}
        <p class="description">{data.group.description}</p>
      {/if}
      {#if data.item}
        <h3>{imageName}</h3>
        <ImageMetadata item={data.item} />
      {/if}
    </aside>
  </div>
</section>

<style>
  .panel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  header {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    border-bottom: 1px solid var(--color-border);
  }

  h2 {
    flex: 1;
    margin: 0;
    font-size: var(--font-size-title);
  }

  nav {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  .position {
    min-width: 4ch;
    text-align: center;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 240px;
  }

  .main {
    min-width: 0;
  }

  .stage {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 200px;
    padding: var(--space-2);
    background: var(--color-page);
    box-shadow: var(--shadow-inset);
    touch-action: pan-y;
  }

  img {
    display: block;
    max-width: 100%;
    max-height: calc(100vh - 160px);
    object-fit: contain;
  }

  .empty {
    margin: 0;
    padding: var(--space-3);
    color: var(--color-text-muted);
  }

  aside {
    padding: var(--space-2);
    border-left: 1px solid var(--color-border);
  }

  h3 {
    margin: 0 0 var(--space-1);
    font-size: var(--font-size-body);
    overflow-wrap: anywhere;
  }

  .description {
    margin: 0 0 var(--space-2);
    white-space: pre-wrap;
  }

  @media (pointer: coarse) {
    nav button {
      min-width: var(--touch-target);
      min-height: var(--touch-target);
    }
  }

  @media (max-width: 640px) {
    .body {
      grid-template-columns: minmax(0, 1fr);
    }

    aside {
      border-left: 0;
      border-top: 1px solid var(--color-border);
    }

    img {
      max-height: 70vh;
    }
  }
</style>
