<script lang="ts">
  import ImageDetail from "#lib/detail/ImageDetail.svelte";
  import NoteDetail from "#lib/detail/NoteDetail.svelte";

  let { data } = $props();
</script>

{#if data.kind === "note"}
  {#key data.note.id}
    <NoteDetail note={data.note} boardPage={data.boardPage}
      newerId={data.newerId}
      olderId={data.olderId}
    />
  {/key}
{:else}
  <ImageDetail {data} />
{/if}
