<script lang="ts">
  import { tick } from "svelte";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import Thumbnail from "#lib/grid/Thumbnail.svelte";
  import type { RelatedItem } from "./types.js";

  let { items }: { items: RelatedItem[] } = $props();

  const listId = $props.id();
  let list = $state<HTMLElement>();
  let open = $state(false);

  const kindLabel = { image: "Image", note: "Note", link: "Link" } as const;

  const links = () => Array.from(list?.querySelectorAll<HTMLElement>("a") ?? []);
  const hasFocus = () => !!list && list.contains(document.activeElement);

  function step(delta: number) {
    const all = links();
    const index = all.indexOf(document.activeElement as HTMLElement) + delta;
    if (index >= 0 && index < all.length) all[index].focus();
  }

  async function focusList() {
    open = true;
    await tick();
    links()[0]?.focus();
  }

  useActions(() => [
    {
      id: "related.focus",
      label: "Focus related items",
      keys: ["R"],
      enabled: () => items.length > 0,
      run: focusList,
    },
    {
      id: "related.previous",
      label: "Previous related item",
      keys: arrowAndVim.up,
      layer: "form",
      enabled: hasFocus,
      run: () => step(-1),
    },
    {
      id: "related.next",
      label: "Next related item",
      keys: arrowAndVim.down,
      layer: "form",
      enabled: hasFocus,
      run: () => step(1),
    },
  ]);
</script>

<section aria-labelledby={`${listId}-title`} class:open>
  <h3 id={`${listId}-title`}>
    <button
      type="button"
      class="toggle"
      aria-expanded={open}
      aria-controls={listId}
      onclick={() => (open = !open)}
    >
      Related ({items.length})
    </button>
    <span class="heading">Related</span>
  </h3>
  <div id={listId} class="content">
    {#if items.length}
      <ul bind:this={list} aria-label="Related items">
        {#each items as item (item.id)}
          <li>
            <a href={`/items/${item.id}`}>
              <span class="preview" aria-hidden="true">
                {#if item.kind === "image"}
                  <Thumbnail id={item.id} />
                {:else}
                  <span class="glyph" aria-hidden="true">{item.kind === "note" ? "¶" : "↗"}</span>
                {/if}
              </span>
              <span class="text">
                <span class="name">{item.name}</span>
                <span class="kind">{kindLabel[item.kind]}</span>
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">Nothing related yet</p>
    {/if}
  </div>
</section>

<style>
  section {
    margin-top: var(--space-3);
  }

  h3 {
    margin: 0 0 var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--font-size);
    font-weight: normal;
    text-transform: uppercase;
  }

  .toggle {
    display: none;
    width: 100%;
    text-align: left;
    min-height: var(--filmstrip-size);
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    color: inherit;
    text-transform: inherit;
  }

  .toggle:focus-visible {
    outline: var(--focus-ring);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  a {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    color: inherit;
    text-decoration: none;
  }

  a:hover,
  a:focus-visible {
    border-color: var(--color-accent);
  }

  .preview {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--filmstrip-size);
    height: var(--filmstrip-size);
    overflow: hidden;
    border-radius: var(--radius);
    background: var(--color-page);
    color: var(--color-text-muted);
  }

  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kind {
    font-size: var(--font-size-small);
    color: var(--color-text-muted);
  }

  .empty {
    margin: 0;
    color: var(--color-text-muted);
  }

  @media (max-width: 640px) {
    .heading {
      display: none;
    }

    .toggle {
      display: block;
    }

    .content {
      display: none;
    }

    .open .content {
      display: block;
    }
  }
</style>
