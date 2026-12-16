<script lang="ts">
  import TrashList from "#lib/trash/TrashList.svelte";

  let { data } = $props();
</script>

<svelte:head><title>Trash</title></svelte:head>

<TrashList images={data.images} />
