<script lang="ts">
  import Uploader from "#lib/upload/Uploader.svelte";
  import ImageGrid from "#lib/grid/ImageGrid.svelte";
  import Pagination from "#lib/grid/Pagination.svelte";

  let { data } = $props();
</script>

<Uploader />

<section class="panel" data-wide>
  <h2>
    Library
    {#if data.total > 0}
      <span class="count">{data.total} {data.total === 1 ? "image" : "images"}</span>
    {/if}
  </h2>
  {#if data.images.length === 0}
    <p>Nothing saved yet.</p>
  {:else}
    <ImageGrid images={data.images} page={data.page} pages={data.pages} />
    <Pagination page={data.page} pages={data.pages} />
  {/if}
</section>

<style>
  .panel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  h2 {
    display: flex;
    justify-content: space-between;
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
    font-size: var(--font-size);
  }

  .count {
    font-weight: normal;
    color: var(--color-text-muted);
  }

  p {
    margin: 0;
    padding: var(--space-3);
  }
</style>
