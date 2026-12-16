<script lang="ts">
  type BoardLink = { id: string; url: string; title: string; status: string };
  let { links }: { links: BoardLink[] } = $props();
</script>

{#if links.length > 0}
  <ul aria-label="Links">
    {#each links as link (link.id)}
      <li>
        <a href={link.url} rel="noreferrer noopener" target="_blank">{link.title}</a>
        <span class="url">{link.url}</span>
        {#if link.status === "pending"}<span class="state">Fetching…</span>{/if}
        {#if link.status === "failed"}<span class="state">Preview unavailable</span>{/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    border-bottom: 1px solid var(--color-border);
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    min-width: 0;
  }

  .url,
  .state {
    color: var(--color-text-muted);
  }

  .url {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
