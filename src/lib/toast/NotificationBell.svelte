<script lang="ts">
  import { motionFly } from "#lib/motion.js";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { toasts as shared, type HistoryEntry, type Toasts } from "./toasts.svelte.js";

  let { toasts = shared }: { toasts?: Toasts } = $props();

  let open = $state(false);
  let selected = $state(0);
  let panel = $state<HTMLElement>();
  let button = $state<HTMLElement>();
  let root = $state<HTMLElement>();

  const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

  function toggle() {
    open = !open;
    selected = 0;
    if (open) toasts.markRead();
  }

  function close() {
    open = false;
    button?.focus();
  }

  function move(delta: number) {
    const last = toasts.history.length - 1;
    selected = Math.max(0, Math.min(last, selected + delta));
  }

  const isLive = (entry: HistoryEntry) =>
    toasts.items.some((toast) => toast.id === entry.id) || entry.live?.() === true;

  function runSelected() {
    const entry = toasts.history[selected];
    if (entry?.action && !isLive(entry)) toasts.runHistoryAction(entry.id);
  }

  function onPointerDown(event: PointerEvent) {
    if (open && !root?.contains(event.target as Node)) open = false;
  }

  $effect(() => {
    const last = Math.max(0, toasts.history.length - 1);
    if (selected > last) selected = last;
  });

  $effect(() => {
    if (open) panel?.focus();
  });

  $effect(() => {
    if (open && toasts.hasUnreadError) toasts.markRead();
  });

  useActions(() => [
    {
      id: "notifications.toggle",
      label: "Show notification history",
      keys: ["N"],
      run: toggle,
      modal: () => open,
    },
    {
      id: "notifications.close",
      label: "Close notification history",
      keys: ["Escape"],
      layer: "dialog",
      run: close,
      enabled: () => open,
      modal: () => open,
    },
    {
      id: "notifications.next",
      label: "Next notification",
      keys: arrowAndVim.down,
      run: () => move(1),
      enabled: () => open,
      modal: () => open,
      layer: "dialog",
    },
    {
      id: "notifications.previous",
      label: "Previous notification",
      keys: arrowAndVim.up,
      run: () => move(-1),
      enabled: () => open,
      modal: () => open,
      layer: "dialog",
    },
    {
      id: "notifications.run",
      label: "Run notification action",
      keys: ["Enter"],
      run: runSelected,
      enabled: () => open,
      modal: () => open,
      layer: "dialog",
    },
  ]);
</script>

<svelte:window onpointerdown={onPointerDown} />

<div class="bell" bind:this={root}>
  <button
    type="button"
    class="toggle"
    bind:this={button}
    aria-label={toasts.hasUnreadError ? "Notifications, unread error" : "Notifications"}
    aria-expanded={open}
    aria-haspopup="dialog"
    onclick={toggle}
  >
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        d="M8 1.5a4 4 0 0 0-4 4v3L2.5 11v1h11v-1L12 8.5v-3a4 4 0 0 0-4-4ZM6.5 13.5a1.5 1.5 0 0 0 3 0"
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linejoin="round"
      />
    </svg>
    {#if toasts.hasUnreadError}<span class="unread" data-testid="unread"></span>{/if}
  </button>
  {#if open}
    <div
      class="panel"
      in:motionFly
      role="dialog"
      aria-label="Notification history"
      tabindex="-1"
      bind:this={panel}
    >
      <h2>Notifications</h2>
      {#if toasts.history.length === 0}
        <p class="empty">Nothing yet.</p>
      {:else}
        <ul>
          {#each toasts.history as entry, index (entry.id)}
            <li data-kind={entry.kind} class:selected={index === selected}>
              <span class="message">
                {entry.message}{#if entry.count > 1}
                  <span class="count">×{entry.count}</span>{/if}
              </span>
              <span class="meta">
                {entry.kind} · {time.format(entry.at)}{#if isLive(entry)}
                  · showing now{/if}{#if entry.handled}
                  · done{/if}
              </span>
              {#if entry.action && !isLive(entry)}
                <button type="button" onclick={() => toasts.runHistoryAction(entry.id)}>
                  {entry.action.label}
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
</div>

<style>
  .bell {
    position: relative;
    display: inline-flex;
    align-items: center;
  }

  .toggle {
    position: relative;
    display: grid;
    place-items: center;
    min-width: 24px;
    min-height: 24px;
    padding: 0;
    border-color: transparent;
    background: transparent;
    box-shadow: none;
    color: inherit;
  }

  .toggle:hover {
    color: var(--color-accent);
  }

  .unread {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-error);
  }

  .panel {
    position: absolute;
    top: 100%;
    right: 0;
    z-index: 30;
    width: min(360px, calc(100vw - 2 * var(--space-2)));
    max-height: 70vh;
    overflow: auto;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    box-shadow: var(--shadow-popover);
    font-weight: normal;
    letter-spacing: normal;
    font-size: var(--font-size);
  }

  h2 {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    font-size: var(--font-size);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0 var(--space-2);
    padding: var(--space-1) var(--space-2);
    border-bottom: 1px solid var(--color-border-light);
  }

  li.selected {
    background: var(--color-surface-raised);
    box-shadow: inset 2px 0 0 var(--color-accent);
  }

  li[data-kind="error"] .message {
    color: var(--color-error);
  }

  .meta,
  .count {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
  }

  .count {
    margin-left: var(--space-1);
  }

  .meta {
    grid-column: 1;
  }

  li button {
    grid-column: 2;
    grid-row: 1 / span 2;
    align-self: center;
  }

  @media (max-width: 600px) {
    .bell {
      position: static;
    }

    .panel {
      right: var(--space-2);
      left: var(--space-2);
      width: auto;
    }
  }

  .empty {
    margin: 0;
    padding: var(--space-2);
    color: var(--color-text-muted);
  }
</style>
