<script lang="ts">
  import ImageDetail from "#lib/detail/ImageDetail.svelte";

  let { data } = $props();
</script>

<ImageDetail {data} />
