<script lang="ts">
  import "../app.css";
  let { children } = $props();
</script>

<header>Magpie</header>
<main>
  {@render children()}
</main>

<style>
  header {
    background: var(--color-brand);
    color: var(--color-brand-contrast);
    padding: var(--space-2) var(--space-4);
    font-size: 13px;
    font-weight: bold;
  }

  main {
    max-width: 1024px;
    margin: 0 auto;
    padding: var(--space-3);
  }
</style>
