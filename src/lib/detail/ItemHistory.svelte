<script lang="ts">
  import { formatDate } from "#lib/format-date.js";
  import {
    isFailureEvent,
    itemEventLabels,
    sourceLabel,
    type HistoryEvent,
  } from "#lib/item-events.js";

  let { events }: { events: HistoryEvent[] } = $props();
</script>

<section aria-labelledby="history-heading">
  <h3 id="history-heading">History</h3>
  {#if events.length === 0}
    <p class="empty">Nothing recorded yet.</p>
  {:else}
    <ol>
      {#each events as event (event.id)}
        <li class:failed={isFailureEvent(event.kind)}>
          <span class="what">{itemEventLabels[event.kind]}</span>
          <span class="meta">
            <time datetime={new Date(event.createdAt).toISOString()}
              >{formatDate("medium", event.createdAt)}</time
            >
            · {sourceLabel(event.source)}
          </span>
          {#if event.message}<span class="message">{event.message}</span>{/if}
        </li>
      {/each}
    </ol>
  {/if}
</section>

<style>
  section {
    margin-top: var(--space-3);
    padding-top: var(--space-2);
    border-top: 1px solid var(--color-border);
  }

  h3 {
    margin: 0 0 var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    font-weight: normal;
    text-transform: uppercase;
  }

  ol {
    display: grid;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    gap: 2px;
  }

  .meta,
  .empty {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
  }

  .empty {
    margin: 0;
  }

  .failed .what {
    color: var(--color-error);
  }

  .message {
    font-size: var(--font-size-small);
    overflow-wrap: anywhere;
  }
</style>
