<script lang="ts">
  import Uploader from "#lib/upload/Uploader.svelte";
</script>

<Uploader />

<section class="panel">
  <h2>Library</h2>
  <p>Nothing saved yet.</p>
</section>

<style>
  .panel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  h2 {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
    font-size: var(--font-size);
  }

  p {
    margin: 0;
    padding: var(--space-3);
  }
</style>
