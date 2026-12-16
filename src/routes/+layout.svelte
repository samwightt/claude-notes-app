<script lang="ts">
  import "../app.css";
  import ShortcutHelp from "#lib/actions/ShortcutHelp.svelte";
  import { handleKeydown, registry } from "#lib/actions/registry.js";
  let { children } = $props();
</script>

<svelte:window onkeydown={(event) => handleKeydown(registry, event)} />

<header>Magpie</header>
<main>
  {@render children()}
</main>
<ShortcutHelp />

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
