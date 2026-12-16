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
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    box-shadow: 0 1px 0 var(--color-border-light) inset;
    padding: var(--space-1) var(--space-3);
    font-size: 12px;
    font-weight: bold;
    letter-spacing: 0.04em;
  }

  main {
    max-width: 1024px;
    margin: 0 auto;
    padding: var(--space-2);
  }
</style>
