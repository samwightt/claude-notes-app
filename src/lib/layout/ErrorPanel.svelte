<script lang="ts">
  import { errorCopy } from "./error-copy.js";

  type Props = { status: number; detail?: string; onretry?: () => void };
  let { status, detail, onretry }: Props = $props();

  const copy = $derived(errorCopy(status));
</script>

<section class="panel" data-centered aria-labelledby="error-title">
  <h1 id="error-title"><span class="status">{status}</span> {copy.title}</h1>
  <div class="body">
    <p class="message">{copy.message}</p>
    {#if detail && status !== 404 && status < 500}<p class="detail">{detail}</p>{/if}
    <div class="actions">
      <a class="button" href="/">Back to library</a>
      {#if copy.retry}
        <button type="button" class="secondary" onclick={() => onretry?.()}>Try again</button>
      {/if}
    </div>
  </div>
</section>

<style>
  .panel {
    width: 100%;
    max-width: 380px;
    box-sizing: border-box;
    margin: var(--space-4) auto;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    box-shadow: var(--shadow-popover);
  }

  h1 {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
    font-size: var(--font-size);
  }

  .status {
    color: var(--color-accent);
    font-variant-numeric: tabular-nums;
  }

  .body {
    padding: var(--space-3);
  }

  p {
    margin: 0 0 var(--space-3);
  }

  .detail {
    color: var(--color-text-muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .actions > :global(*) {
    min-height: var(--touch-target);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  @media (min-width: 481px) {
    .actions > :global(*) {
      min-height: 0;
    }
  }
</style>
