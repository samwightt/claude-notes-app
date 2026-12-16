<script lang="ts">
  import { untrack } from "svelte";
  import "../app.css";
  import { page } from "$app/state";
  import ShortcutHelp from "#lib/actions/ShortcutHelp.svelte";
  import { handleKeydown, handlePaste, registry } from "#lib/actions/registry.js";
  import Toaster from "#lib/toast/Toaster.svelte";
  import ToastStack from "#lib/toast/ToastStack.svelte";
  import AppHeader from "#lib/layout/AppHeader.svelte";
  import { syncTheme } from "../lib/theme";
  let { children, data } = $props();

  $effect(() => syncTheme(document, data.theme));
  $effect(() => {
    const shortcuts = data.shortcuts;
    untrack(() => registry.setOverrides(shortcuts));
  });
</script>

<svelte:window
  onkeydown={(event) => handleKeydown(registry, event)}
  onpaste={(event) => handlePaste(registry, event)}
/>

{#if data.signedIn}
  <AppHeader
    signedIn={data.signedIn}
    account={data.account}
    query={page.url.pathname === "/" ? (page.url.searchParams.get("q") ?? "").trim() : ""}
  />
{/if}
<main>
  {@render children()}
</main>
<ShortcutHelp />
<ToastStack>
  <Toaster />
</ToastStack>

<style>
  main {
    max-width: var(--page-narrow);
    margin: 0;
    padding: var(--space-2) var(--space-3);
    padding-bottom: calc(var(--space-2) + var(--toast-clearance, 0px));
  }

  main:has(:global([data-wide], [data-centered])) {
    max-width: var(--page-wide);
    margin: 0 auto;
  }
</style>
