<script lang="ts">
  import { motionFly } from "#lib/motion.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import type { UploadEntry } from "./upload-queue.svelte.js";

  let {
    entries,
    dismiss,
    clearFinished,
    hideAfter = 4000,
  }: {
    entries: UploadEntry[];
    dismiss: (id: number) => void;
    clearFinished: () => void;
    hideAfter?: number;
  } = $props();

  const active = $derived(
    entries.filter((entry) => entry.status === "queued" || entry.status === "uploading"),
  );
  const finished = $derived(
    entries.filter((entry) => entry.status === "done" || entry.status === "error"),
  );
  const failed = $derived(entries.filter((entry) => entry.status === "error"));
  const settledOk = $derived(entries.length > 0 && active.length === 0 && failed.length === 0);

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
      enabled: () => finished.length > 0,
      run: clearFinished,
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
      <span role="status">{title}</span>
      {#if finished.length > 0}
        <button type="button" class="plain" onclick={clearFinished}>Dismiss all</button>
      {/if}
    </header>
    <ul>
      {#each entries as entry (entry.id)}
        <li data-status={entry.status}>
          <span class="name">{entry.name}</span>
          {#if entry.status === "error"}
            <span class="error" role="alert">{entry.error}</span>
            <button type="button" class="plain" onclick={() => dismiss(entry.id)}>Dismiss</button>
          {:else if entry.status === "done"}
            <span class="state">Uploaded</span>
          {:else if entry.status === "queued"}
            <span class="state">Waiting</span>
          {:else}
            <progress aria-label="Uploading {entry.name}" max="1" value={entry.progress}></progress>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .toast {
    position: fixed;
    right: var(--space-3);
    bottom: var(--space-3);
    z-index: 20;
    width: 320px;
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
    justify-content: space-between;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    font-weight: bold;
  }

  ul {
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
    color: var(--color-error);
    max-width: 50%;
  }

  progress {
    width: 100px;
    accent-color: var(--color-accent);
  }

  .plain {
    background: var(--color-surface-raised);
    color: var(--color-text);
    font-weight: normal;
    padding: 0 var(--space-2);
  }

  @media (max-width: 600px) {
    .toast {
      right: 0;
      bottom: 0;
      left: 0;
      width: auto;
      border-width: 1px 0 0;
      border-radius: 0;
    }
  }
</style>
