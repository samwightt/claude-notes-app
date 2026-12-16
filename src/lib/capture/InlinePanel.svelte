<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Attachment } from "svelte/attachments";

  type Props = {
    ariaLabel: string;
    label: string;
    saveLabel: string;
    busy?: boolean;
    canSave?: boolean;
    error?: string | null;
    errorId?: string;
    onsubmit?: (event: SubmitEvent) => void;
    oncancel: () => void;
    method?: "POST";
    action?: string;
    attach?: Attachment<HTMLFormElement>;
    children: Snippet;
  };
  let {
    ariaLabel,
    label,
    saveLabel,
    busy = false,
    canSave = true,
    error = null,
    errorId,
    onsubmit,
    oncancel,
    method,
    action,
    attach,
    children,
  }: Props = $props();
</script>

<form class="panel" aria-label={ariaLabel} {method} {action} {onsubmit} {@attach attach}>
  <label>
    <span>{label}</span>
    {@render children()}
  </label>
  {#if error}<p class="error" id={errorId} role="alert">{error}</p>{/if}
  <div class="buttons">
    <button type="button" class="secondary" onclick={oncancel}>Cancel</button>
    <button type="submit" aria-busy={busy} disabled={busy || !canSave}>{saveLabel}</button>
  </div>
</form>

<style>
  .panel {
    order: 1;
    flex: 1 1 100%;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  label {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    text-align: left;
  }

  span {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    text-transform: uppercase;
  }

  label :global(input),
  label :global(textarea) {
    box-sizing: border-box;
    width: 100%;
  }

  .error {
    margin: 0;
    color: var(--color-error);
  }

  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }

  @media (max-width: 640px), (pointer: coarse) {
    .buttons button,
    label :global(input) {
      min-height: var(--touch-target);
    }

    label :global(textarea) {
      font-size: var(--font-size-large);
    }
  }
</style>
