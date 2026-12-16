<script lang="ts">
  import GroupDetail from "#lib/detail/GroupDetail.svelte";
  import ImageDetail from "#lib/detail/ImageDetail.svelte";
  import LinkDetail from "#lib/links/LinkDetail.svelte";
  import NoteDetail from "#lib/detail/NoteDetail.svelte";

  let { data } = $props();
</script>

{#if data.kind === "note"}
  {#key data.note.id}
    <NoteDetail
      note={data.note}
      boardPage={data.boardPage}
      position={data.position}
      newerId={data.newerId}
      olderId={data.olderId}
      tags={data.tags}
      knownTags={data.knownTags}
      addTagForm={data.addTagForm}
    />
  {/key}
{:else if data.kind === "group"}
  <GroupDetail {data} />
{:else if data.kind === "link"}
  {#key data.link.id}
    <LinkDetail {data} />
  {/key}
{:else}
  <ImageDetail {data} />
{/if}
