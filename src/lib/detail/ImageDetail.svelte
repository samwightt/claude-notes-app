<script lang="ts">
  import { goto } from "$app/navigation";
  import type { DetailData } from "./types.js";
  import Filmstrip from "./Filmstrip.svelte";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { pageHref } from "#lib/grid/pagination.js";
  import { setTrashed } from "#lib/trash/client.js";
  import {
    dateSourceLabel,
    formatBytes,
    formatCamera,
    formatLocation,
    resolveDate,
  } from "./metadata.js";

  let { data }: { data: DetailData } = $props();

  const item = $derived(data.item);
  const when = $derived(resolveDate(item));
  const camera = $derived(formatCamera(item.cameraMake, item.cameraModel));
  const location = $derived(formatLocation(item.latitude, item.longitude));
  const name = $derived(item.title ?? item.originalName ?? "Image");
  const boardHref = $derived(pageHref(data.boardPage));
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeStyle: "short" });

  async function moveToTrash() {
    if (await setTrashed(item.id, true)) await goto(boardHref);
  }

  useActions(() => [
    {
      id: "detail.trash",
      label: "Move image to trash",
      keys: ["Delete"],
      run: () => void moveToTrash(),
    },
    {
      id: "detail.newer",
      label: "Newer image",
      keys: arrowAndVim.left,
      run: () => void goto(`/items/${data.newerId}`),
      enabled: () => data.newerId !== null,
    },
    {
      id: "detail.older",
      label: "Older image",
      keys: arrowAndVim.right,
      run: () => void goto(`/items/${data.olderId}`),
      enabled: () => data.olderId !== null,
    },
    {
      id: "detail.back",
      label: "Back to the board",
      keys: ["Escape"],
      run: () => void goto(boardHref),
    },
  ]);
</script>

<svelte:head><title>{name}</title></svelte:head>

<section class="panel" data-wide>
  <header>
    <h2>{name}</h2>
    <nav aria-label="Image navigation">
      {#if data.newerId}
        <a class="button secondary" href={`/items/${data.newerId}`} title="Newer image (← or h)"
          >← Newer</a
        >
      {:else}
        <button type="button" class="secondary" disabled title="This is the newest image"
          >← Newer</button
        >
      {/if}
      <a class="button secondary" href={boardHref} title="Back to the board (Esc)">Board</a>
      {#if data.olderId}
        <a class="button secondary" href={`/items/${data.olderId}`} title="Older image (→ or l)"
          >Older →</a
        >
      {:else}
        <button type="button" class="secondary" disabled title="This is the oldest image"
          >Older →</button
        >
      {/if}
    </nav>
    <button type="button" class="danger" onclick={moveToTrash}>Move to trash</button>
  </header>
  <div class="body">
    <div class="main">
      <div class="stage">
        <img src={`/items/${item.id}/display`} alt={name} />
      </div>
      <Filmstrip ids={data.strip} currentId={item.id} />
    </div>
    <aside aria-label="Image details"><dl>
      <dt>Date</dt>
      <dd>
        <time datetime={when.date.toISOString()}>{dateFormat.format(when.date)}</time>
        <span class="source">{dateSourceLabel[when.source]}</span>
      </dd>
      {#if location}
        <dt>Location</dt>
        <dd>{location}</dd>
      {/if}
      {#if camera}
        <dt>Camera</dt>
        <dd>{camera}</dd>
      {/if}
      {#if item.originalName}
        <dt>File name</dt>
        <dd class="file">{item.originalName}</dd>
      {/if}
      {#if item.mimeType}
        <dt>Type</dt>
        <dd>{item.mimeType}</dd>
      {/if}
      {#if item.sizeBytes !== null}
        <dt>Size</dt>
        <dd>{formatBytes(item.sizeBytes)}</dd>
      {/if}
    </dl></aside>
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
    gap: var(--space-2);
    align-items: center;
    justify-content: space-between;
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
  }

  h2 {
    margin: 0;
    font-size: var(--font-size);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  nav {
    display: flex;
    flex: none;
    gap: var(--space-1);
  }

  nav > * {
    min-width: 4.5em;
  }

  @media (pointer: coarse) {
    nav > * {
      min-width: var(--touch-target);
    }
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
  }

  img {
    display: block;
    max-width: 100%;
    max-height: calc(100vh - 120px);
    object-fit: contain;
  }

  aside {
    padding: var(--space-2);
    border-left: 1px solid var(--color-border);
  }

  dl {
    margin: 0;
  }

  dt {
    margin-top: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    text-transform: uppercase;
  }

  dt:first-child {
    margin-top: 0;
  }

  dd {
    margin: 0;
  }

  .source {
    display: block;
    color: var(--color-text-muted);
  }

  .file {
    overflow-wrap: anywhere;
  }

  @media (max-width: 640px) {
    header {
      flex-wrap: wrap;
    }

    h2 {
      flex: 1 1 100%;
    }

    nav {
      flex: 1;
    }

    nav > * {
      flex: 1;
    }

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
