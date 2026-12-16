<script lang="ts">
  import { pageHref, pageWindow } from "./pagination.js";

  let { page, pages, query = "" }: { page: number; pages: number; query?: string } = $props();
  const href = (target: number) => pageHref(target, new URLSearchParams(query));
  const links = $derived(pageWindow(page, pages));
</script>

{#if pages > 1}
  <nav aria-label="Pages">
    {#if page > 1}
      <a class="button secondary" href={href(page - 1)} rel="prev">Newer</a>
    {:else}
      <span class="disabled" aria-hidden="true">Newer</span>
    {/if}
    {#each links as link, index (link === "gap" ? `gap-${index}` : link)}
      {#if link === "gap"}
        <span class="gap" aria-hidden="true">…</span>
      {:else if link === page}
        <span class="current" aria-current="page">{link}</span>
      {:else}
        <a class="button secondary" href={href(link)} aria-label={`Page ${link}`}>{link}</a>
      {/if}
    {/each}
    {#if page < pages}
      <a class="button secondary" href={href(page + 1)} rel="next">Older</a>
    {:else}
      <span class="disabled" aria-hidden="true">Older</span>
    {/if}
  </nav>
{/if}

<style>
  nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--space-1);
    padding: var(--space-2);
  }

  a {
    min-width: 28px;
    padding-inline: var(--space-2);
  }

  .current,
  .disabled,
  .gap {
    min-width: 28px;
    padding: var(--space-1) var(--space-2);
    text-align: center;
    border: 1px solid transparent;
    border-radius: var(--radius);
  }

  .current {
    background: var(--gradient-button);
    border-color: var(--color-control-border);
    color: var(--color-accent-contrast);
    font-weight: bold;
  }

  .disabled,
  .gap {
    color: var(--color-text-muted);
    opacity: 0.6;
  }

  @media (pointer: coarse) {
    a,
    .current,
    .disabled,
    .gap {
      min-height: var(--touch-target);
      min-width: var(--touch-target);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
  }
</style>
