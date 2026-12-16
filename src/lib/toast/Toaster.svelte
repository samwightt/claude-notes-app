<script lang="ts">
  import { motionFly } from "#lib/motion.js";
  import { toasts as shared, type Toasts } from "./toasts.svelte.js";

  let { toasts = shared }: { toasts?: Toasts } = $props();
</script>

<div class="toaster" aria-live="polite">
  {#each toasts.items as toast (toast.id)}
    <div class="toast" transition:motionFly data-kind={toast.kind} role={toast.kind === "error" ? "alert" : "status"}>
      <span>{toast.message}</span>
      <button type="button" class="plain" onclick={() => toasts.dismiss(toast.id)}>Dismiss</button>
    </div>
  {/each}
</div>

<style>
  .toaster {
    position: fixed;
    left: var(--space-3);
    bottom: var(--space-3);
    z-index: 20;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    max-width: calc(100vw - 2 * var(--space-3));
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

  .plain {
    background: none;
    border: none;
    color: inherit;
    font-weight: normal;
    text-decoration: underline;
    min-height: var(--touch-target);
    padding: 0 var(--space-1);
  }
</style>
