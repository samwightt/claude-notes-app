<script lang="ts">
  import { motionFly } from "#lib/motion.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { toasts as shared, type Toasts } from "./toasts.svelte.js";

  let { toasts = shared }: { toasts?: Toasts } = $props();

  useActions(() => [
    {
      id: "toast.undo",
      label: "Undo",
      keys: ["z"],
      layer: "toast",
      enabled: () => toasts.undoable !== undefined,
      run: () => {
        const toast = toasts.undoable;
        if (toast) toasts.runAction(toast.id);
      },
    },
  ]);
</script>

<div class="toaster" aria-live="polite">
  {#each toasts.items as toast (toast.id)}
    <div class="toast" transition:motionFly data-kind={toast.kind} role={toast.kind === "error" ? "alert" : "status"}>
      <span>{toast.message}</span>
      {#if toast.count > 1}<span class="count" aria-hidden="true">×{toast.count}</span><span class="sr-only">{toast.count} times</span>{/if}
      {#if toast.action}
        {@const action = toast.action}
        <button type="button" onclick={() => toasts.runAction(toast.id)}>{action.label}</button>
      {/if}
      <button type="button" class="close" aria-label="Dismiss" onclick={() => toasts.dismiss(toast.id)}>
        <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
          <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" />
        </svg>
      </button>
    </div>
  {/each}
</div>

<style>
  .toaster {
    display: flex;
    flex-direction: column;
    align-items: inherit;
    gap: var(--space-1);
  }

  .toast {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    box-shadow: var(--shadow-popover);
  }

  .count {
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .close {
    display: grid;
    place-items: center;
    min-width: 24px;
    min-height: 24px;
    padding: 0;
    border-color: transparent;
    background: transparent;
    box-shadow: none;
    color: var(--color-text-muted);
  }

  .close:hover {
    color: var(--color-text);
  }

  .toast[data-kind="error"] {
    color: var(--color-error);
  }
</style>
