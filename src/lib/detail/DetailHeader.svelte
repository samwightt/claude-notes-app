<script lang="ts">
  import type { Snippet } from "svelte";
  import { useHints } from "#lib/actions/hints.svelte.js";
  import type { DetailStep } from "./types.js";

  let {
    name,
    noun,
    newerId,
    olderId,
    boardHref,
    ontrash,
    position,
    steps,
    actions,
  }: {
    name: string;
    noun: string;
    newerId?: string | null;
    olderId?: string | null;
    boardHref: string;
    ontrash?: () => void;
    position?: { current: number; total: number };
    steps?: { newer: DetailStep; older: DetailStep };
    actions?: Snippet;
  } = $props();

  const hints = useHints();
  const label = $derived(noun.charAt(0).toUpperCase() + noun.slice(1));
  const newer = $derived<DetailStep>(
    steps?.newer ?? {
      href: newerId ? `/items/${newerId}` : null,
      label: "← Newer",
      action: "detail.newer",
      unavailable: `This is the newest ${noun}`,
    },
  );
  const older = $derived<DetailStep>(
    steps?.older ?? {
      href: olderId ? `/items/${olderId}` : null,
      label: "Older →",
      action: "detail.older",
      unavailable: `This is the oldest ${noun}`,
    },
  );
</script>

{#snippet step(item: DetailStep)}
  {#if item.href}
    <a
      class="button secondary"
      href={item.href}
      title={hints.title(item.action)}
      aria-keyshortcuts={hints.shortcuts(item.action)}>{item.label}</a
    >
  {:else}
    <button type="button" class="secondary" disabled title={item.unavailable}>{item.label}</button>
  {/if}
{/snippet}

<header>
  <div class="title">
    <h2>{name}</h2>
    {#if position}<span class="position">{position.current} of {position.total}</span>{/if}
  </div>
  <nav aria-label={`${label} navigation`}>
    {@render step(newer)}
    <a
      class="button secondary"
      href={boardHref}
      title={hints.title("detail.back")}
      aria-keyshortcuts={hints.shortcuts("detail.back")}>Board</a
    >
    {@render step(older)}
  </nav>
  <div class="end">
    {#if actions}
      {@render actions()}
    {:else if ontrash}
      <button type="button" class="danger" onclick={ontrash}>Move to trash</button>
    {/if}
  </div>
</header>

<style>
  header {
    display: flex;
    gap: var(--space-2);
    align-items: center;
    justify-content: space-between;
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
  }

  h2 {
    margin: 0;
    font-size: var(--font-size);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .title {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    min-width: 0;
  }

  .position {
    flex: none;
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    white-space: nowrap;
  }

  nav {
    display: flex;
    flex: none;
    gap: var(--space-1);
  }

  nav > * {
    min-width: 4.5em;
  }

  @media (pointer: coarse) {
    nav > * {
      min-width: var(--touch-target);
    }
  }

  nav > * {
    white-space: nowrap;
  }

  @media (max-width: 640px) {
    header {
      display: grid;
      grid-template-areas:
        "title trash"
        "nav nav";
      grid-template-columns: minmax(0, 1fr) auto;
    }

    .title {
      grid-area: title;
    }

    .end {
      grid-area: trash;
    }

    nav {
      grid-area: nav;
    }

    nav > * {
      flex: 1;
    }
  }
</style>
