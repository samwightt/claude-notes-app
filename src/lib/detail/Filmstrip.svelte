<script lang="ts">
  import { goto } from "$app/navigation";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import Thumbnail from "#lib/grid/Thumbnail.svelte";

  let { ids, currentId }: { ids: string[]; currentId: string } = $props();

  let strip = $state<HTMLElement>();
  let focusedId = $state<string>();
  const activeId = $derived(focusedId && ids.includes(focusedId) ? focusedId : currentId);

  function focusLink(id: string) {
    focusedId = id;
    strip?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus();
  }

  function step(delta: number) {
    const index = ids.indexOf(activeId) + delta;
    if (index >= 0 && index < ids.length) focusLink(ids[index]);
  }

  const hasFocus = () => !!strip && strip.contains(document.activeElement);

  useActions(() => [
    {
      id: "filmstrip.previous",
      label: "Previous in filmstrip",
      keys: arrowAndVim.left,
      layer: "form",
      enabled: hasFocus,
      run: () => step(-1),
    },
    {
      id: "filmstrip.next",
      label: "Next in filmstrip",
      keys: arrowAndVim.right,
      layer: "form",
      enabled: hasFocus,
      run: () => step(1),
    },
  ]);

  $effect(() => {
    void currentId;
    strip
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView?.({ inline: "center", block: "nearest" });
  });
</script>

{#if ids.length > 1}
  <nav class="strip" aria-label="Neighbouring images" bind:this={strip}>
    {#each ids as id, i (id)}
      <a
        href={`/items/${id}`}
        data-id={id}
        aria-current={id === currentId ? "true" : undefined}
        aria-label={`Image ${i + 1} of ${ids.length}`}
        tabindex={id === activeId ? 0 : -1}
        onfocus={() => (focusedId = id)}
      >
        <Thumbnail {id} />
      </a>
    {/each}
  </nav>
{/if}

<style>
  .strip {
    display: flex;
    gap: var(--space-1);
    padding: var(--space-1) var(--space-2);
    overflow-x: auto;
    border-top: 1px solid var(--color-border);
    background: var(--color-surface);
  }

  a {
    position: relative;
    flex: none;
    width: 56px;
    height: 56px;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    opacity: 0.7;
  }

  a:hover,
  a:focus-visible {
    opacity: 1;
  }

  a[aria-current="true"] {
    opacity: 1;
    border-color: var(--color-accent);
    outline: var(--focus-ring);
    outline-offset: -2px;
  }

  @media (pointer: coarse) {
    a {
      width: var(--touch-target);
      height: var(--touch-target);
    }
  }
</style>
