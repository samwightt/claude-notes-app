<script lang="ts">
  import { goto } from "$app/navigation";
  import DetailHeader from "./DetailHeader.svelte";
  import TagEditor from "./TagEditor.svelte";
  import type { DetailData } from "./types.js";
  import Filmstrip from "./Filmstrip.svelte";
  import Uploader from "#lib/upload/Uploader.svelte";
  import { createGroupUploader } from "#lib/upload/group-upload.js";
  import ImageMetadata from "./ImageMetadata.svelte";
  import ImageText from "./ImageText.svelte";
  import ItemHistory from "./ItemHistory.svelte";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { useDetailBack } from "./use-detail-back.svelte.js";
  import { pageHref } from "#lib/grid/pagination.js";
  import { setTrashed } from "#lib/trash/client.js";

  let { data }: { data: DetailData } = $props();

  const item = $derived(data.item);
  const name = $derived(item.title ?? item.originalName ?? "Image");
  const boardHref = $derived(pageHref(data.boardPage));

  let uploader = $state<ReturnType<typeof Uploader>>();
  const groupUpload = $derived(
    createGroupUploader({ targetId: item.groupId ?? item.id, isGroup: item.groupId !== null }),
  );

  async function moveToTrash() {
    if (await setTrashed(item.id, true)) await goto(boardHref);
  }

  useDetailBack(() => boardHref);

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
  ]);
</script>

<svelte:head><title>{name}</title></svelte:head>

{#key item.id}
  <Uploader
    bind:this={uploader}
    upload={groupUpload}
    captureText={false}
    chooseAction={false}
  />
{/key}

<section class="panel" data-wide>
  <DetailHeader
    {name}
    noun="image"
    newerId={data.newerId}
    olderId={data.olderId}
    {boardHref}
    position={data.position}
    ontrash={moveToTrash}
  />
  <div class="body">
    <div class="main">
      <div class="stage">
        <img src={`/items/${item.id}/display`} alt={name} />
      </div>
      <Filmstrip ids={data.strip} currentId={item.id} />
    </div>
    <aside aria-label="Image details">
      <ImageText id={item.id} title={item.title} description={item.description} />
      <ImageMetadata {item} />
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
    max-height: calc(100dvh - 160px);
    object-fit: contain;
  }

  aside {
    padding: var(--space-2);
    border-left: 1px solid var(--color-border);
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
