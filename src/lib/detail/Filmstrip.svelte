<script lang="ts">
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import Thumbnail from "#lib/grid/Thumbnail.svelte";

  let {
    ids,
    currentId,
    hrefFor = (id) => `/items/${id}`,
  }: { ids: string[]; currentId: string; hrefFor?: (id: string, index: number) => string } =
    $props();

  let strip = $state<HTMLElement>();
  let focused = $state<{ currentId: string; id: string }>();
  const activeId = $derived(
    focused?.currentId === currentId && ids.includes(focused.id) ? focused.id : currentId,
  );

  function focusLink(id: string) {
    focused = { currentId, id };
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
        href={hrefFor(id, i)}
        data-id={id}
        aria-current={id === currentId ? "true" : undefined}
        aria-label={id === currentId ? `Image ${i + 1} (current)` : `Open image ${i + 1}`}
        tabindex={id === activeId ? 0 : -1}
        onfocus={() => (focused = { currentId, id })}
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
    width: var(--filmstrip-size);
    height: var(--filmstrip-size);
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
