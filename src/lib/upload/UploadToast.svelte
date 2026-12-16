<script lang="ts">
  import { motionFly } from "#lib/motion.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import type { UploadEntry } from "./upload-queue.svelte.js";

  let {
    entries,
    dismiss,
    clearFinished,
    retry,
    retryFailed,
    hideAfter = 4000,
    collapseAbove = 3,
  }: {
    entries: UploadEntry[];
    dismiss: (id: number) => void;
    clearFinished: () => void;
    retry: (id: number) => void;
    retryFailed: () => void;
    hideAfter?: number;
    collapseAbove?: number;
  } = $props();

  const active = $derived(
    entries.filter((entry) => entry.status === "queued" || entry.status === "uploading"),
  );
  const finished = $derived(
    entries.filter((entry) => entry.status === "done" || entry.status === "error"),
  );
  const failed = $derived(entries.filter((entry) => entry.status === "error"));
  const settledOk = $derived(entries.length > 0 && active.length === 0 && failed.length === 0);

  let expandedChoice = $state<boolean | null>(null);
  const expanded = $derived(expandedChoice ?? entries.length <= collapseAbove);
  const overall = $derived(
    entries.length === 0
      ? 0
      : entries.reduce(
          (sum, entry) =>
            sum +
            (entry.status === "done" || entry.status === "error"
              ? 1
              : entry.status === "uploading"
                ? entry.progress
                : 0),
          0,
        ) / entries.length,
  );

  $effect(() => {
    if (entries.length === 0) expandedChoice = null;
  });

  $effect(() => {
    if (!settledOk) return;
    const timer = setTimeout(clearFinished, hideAfter);
    return () => clearTimeout(timer);
  });

  useActions(() => [
    {
      id: "upload.dismiss",
      label: "Dismiss upload notifications",
      keys: ["Escape"],
      layer: "toast",
      enabled: () => finished.length > 0,
      run: clearFinished,
    },
    {
      id: "upload.retry",
      label: "Retry failed uploads",
      keys: ["r"],
      enabled: () => failed.length > 0,
      run: retryFailed,
    },
  ]);

  const title = $derived(
    active.length > 0
      ? `Uploading ${active.length} of ${entries.length}`
      : failed.length > 0
        ? `${failed.length} failed`
        : "Uploaded",
  );
</script>

{#if entries.length > 0}
  <section class="toast" transition:motionFly aria-label="Uploads">
    <header>
      <span role="status" class="title">{title}</span>
      <div class="actions">
        {#if failed.length > 0}
          <button type="button" onclick={retryFailed}>
            {failed.length === 1 ? "Retry" : "Retry failed"}
          </button>
        {/if}
        {#if finished.length > 0}
          <button type="button" class="secondary" onclick={clearFinished}>Dismiss all</button>
        {/if}
        <button
          type="button"
          class="secondary toggle"
          aria-expanded={expanded}
          aria-label={expanded ? "Hide file list" : "Show file list"}
          onclick={() => (expandedChoice = !expanded)}
        >
          <span aria-hidden="true">{expanded ? "▾" : "▴"}</span>
        </button>
      </div>
    </header>
    {#if !expanded || active.length > 0}
      <progress
        class="overall"
        aria-label="Overall upload progress"
        max="1"
        value={overall}
      ></progress>
    {/if}
    {#if expanded}
      <ul>
        {#each entries as entry (entry.id)}
          <li data-status={entry.status}>
            <span class="name">{entry.name}</span>
            {#if entry.status === "error"}
              <span class="error" role="alert">{entry.error}</span>
              <button type="button" onclick={() => retry(entry.id)}>Retry</button>
              <button type="button" class="secondary" onclick={() => dismiss(entry.id)}>
                Dismiss
              </button>
            {:else if entry.status === "done"}
              <span class="state">Uploaded</span>
            {:else if entry.status === "queued"}
              <span class="state">Waiting</span>
            {:else}
              <progress aria-label="Uploading {entry.name}" max="1" value={entry.progress}
              ></progress>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .toast {
    position: fixed;
    right: var(--space-3);
    bottom: var(--space-3);
    z-index: 20;
    width: 360px;
    max-height: 50vh;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    box-shadow: var(--shadow-popover);
  }

  header {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    font-weight: bold;
  }

  .title,
  .actions button {
    white-space: nowrap;
  }

  .actions {
    display: flex;
    gap: var(--space-1);
  }

  .overall {
    display: block;
    width: 100%;
    height: 4px;
    border-bottom: 1px solid var(--color-border);
    accent-color: var(--color-accent);
  }

  ul {
    min-height: 0;
    list-style: none;
    margin: 0;
    padding: 0;
    overflow-y: auto;
  }

  li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
  }

  li + li {
    border-top: 1px solid var(--color-border);
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .state {
    color: var(--color-text-muted);
  }

  .error {
    order: 1;
    flex-basis: 100%;
    color: var(--color-error);
  }

  li[data-status="error"] {
    flex-wrap: wrap;
    row-gap: 2px;
  }

  progress {
    width: 100px;
    accent-color: var(--color-accent);
  }

  @media (pointer: coarse) {
    .toast button {
      min-height: var(--touch-target);
      min-width: var(--touch-target);
    }

    li {
      min-height: var(--touch-target);
    }
  }

  @media (max-width: 600px) {
    .toast {
      right: var(--space-2);
      left: var(--space-2);
      bottom: calc(var(--space-2) + env(safe-area-inset-bottom));
      width: auto;
      max-height: 40vh;
      overflow: hidden;
    }
  }
</style>
