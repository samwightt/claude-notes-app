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
      {#if toast.action}
        {@const action = toast.action}
        <button type="button" onclick={() => toasts.runAction(toast.id)}>{action.label}</button>
      {/if}
      <button type="button" class="secondary" onclick={() => toasts.dismiss(toast.id)}>Dismiss</button>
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

  .toaster:empty {
    display: none;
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

  .toast[data-kind="error"] {
    color: var(--color-error);
  }
</style>
