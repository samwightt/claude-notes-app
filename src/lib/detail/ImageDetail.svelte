<script lang="ts">
  import { formatDate } from "#lib/format-date.js";
  import { goto } from "$app/navigation";
  import DetailHeader from "./DetailHeader.svelte";
  import TagEditor from "./TagEditor.svelte";
  import type { DetailData } from "./types.js";
  import Filmstrip from "./Filmstrip.svelte";
  import Uploader from "#lib/upload/Uploader.svelte";
  import { createGroupUploader } from "#lib/upload/group-upload.js";
  import ItemHistory from "./ItemHistory.svelte";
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

  let uploader = $state<ReturnType<typeof Uploader>>();
  let dragging = $state(false);
  const groupUpload = $derived(
    createGroupUploader({ targetId: item.groupId ?? item.id, isGroup: item.groupId !== null }),
  );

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
      id: "detail.add-image",
      label: "Add image to group",
      keys: ["a"],
      run: () => uploader?.choose(),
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

<Uploader
  bind:this={uploader}
  bind:dragging
  upload={groupUpload}
  captureText={false}
  chooseAction={false}
/>

<section class="panel" data-wide>
  <DetailHeader
    {name}
    noun="image"
    newerId={data.newerId}
    olderId={data.olderId}
    {boardHref}
    ontrash={moveToTrash}
  />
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
        <time datetime={when.date.toISOString()}>{formatDate("long", when.date)}</time>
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
    </dl>
      <div class="add">
        <button type="button" class="secondary" onclick={() => uploader?.choose()}>Add image</button>
      </div>
      <ItemHistory events={data.events} />
      <TagEditor tags={data.tags} knownTags={data.knownTags} form={data.addTagForm} />
    </aside>
  </div>
</section>

<style>
  .panel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 240px;
  }

  .main {
    min-width: 0;
  }

  .add {
    margin: var(--space-3) 0;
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
