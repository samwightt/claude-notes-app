<script lang="ts">
  import "../app.css";
  import ShortcutHelp from "#lib/actions/ShortcutHelp.svelte";
  import { handleKeydown, registry } from "#lib/actions/registry.js";
  import Toaster from "#lib/toast/Toaster.svelte";
  import AppHeader from "#lib/layout/AppHeader.svelte";
  import { syncTheme } from "../lib/theme";
  let { children, data } = $props();

  $effect(() => syncTheme(document, data.theme));
</script>

<svelte:window onkeydown={(event) => handleKeydown(registry, event)} />

<AppHeader signedIn={data.signedIn} />
<main>
  {@render children()}
</main>
<ShortcutHelp />
<Toaster />

<style>
  main {
    max-width: 1024px;
    margin: 0 auto;
    padding: var(--space-2);
  }
</style>
