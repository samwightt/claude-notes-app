<script lang="ts">
  import { tagHref } from "./tag-filter.js";

  type Props = {
    tags: { id: string; name: string; count: number }[];
    active: string | null;
    query?: string;
  };
  let { tags, active, query = "" }: Props = $props();
  const params = $derived(new URLSearchParams(query));
  const isActive = (name: string) => active?.toLowerCase() === name.toLowerCase();
</script>

{#if tags.length || active}
  <nav aria-label="Filter by tag">
    <span class="label">Tags</span>
    <ul>
      {#each tags as tag (tag.id)}
        <li>
          <a
            href={isActive(tag.name) ? tagHref(null, params) : tagHref(tag.name, params)}
            aria-current={isActive(tag.name) ? "true" : undefined}
            class:active={isActive(tag.name)}
          >
            {tag.name} <span class="count">{tag.count}</span>
          </a>
        </li>
      {/each}
    </ul>
    {#if active}
      <a class="clear" href={tagHref(null, params)}>Clear filter</a>
    {/if}
  </nav>
{/if}

<style>
  nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    border-bottom: 1px solid var(--color-border);
  }

  .label,
  .count {
    color: var(--color-text-muted);
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li a {
    display: inline-flex;
    gap: var(--space-1);
    align-items: center;
    min-height: var(--touch-target);
    padding: 0 var(--space-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-page);
    text-decoration: none;
  }

  li a.active {
    border-color: var(--color-accent);
    font-weight: bold;
  }

  .clear {
    margin-left: auto;
  }
</style>
