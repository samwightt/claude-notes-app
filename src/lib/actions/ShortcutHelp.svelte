<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { motionFade, motionFly } from "#lib/motion.js";
  import { registry, type Action } from "./registry.js";

  let open = $state(false);
  let actions = $state.raw<Action[]>([]);
  let dialog = $state<HTMLElement>();

  const toggle: Action = {
    id: "shortcuts.toggle",
    label: "Show keyboard shortcuts",
    keys: ["?"],
    run: toggleOpen,
    modal: () => open,
  };
  const close: Action = {
    id: "shortcuts.close",
    label: "Close keyboard shortcuts",
    keys: ["Escape"],
    layer: "dialog",
    run: () => (open = false),
    enabled: () => open,
    modal: () => open,
  };

  function toggleOpen() {
    open = !open;
    if (open) refresh();
  }

  let previous: HTMLElement | null = null;
  $effect(() => {
    if (open) {
      previous = document.activeElement as HTMLElement | null;
      dialog?.focus();
    } else {
      previous?.focus();
      previous = null;
    }
  });

  function refresh() {
    actions = untrack(() => registry.list());
  }

  onMount(() => {
    const unregister = registry.register(toggle, close);
    const unsubscribe = registry.subscribe(refresh);
    refresh();
    return () => {
      unsubscribe();
      unregister();
    };
  });

  function keyLabel(key: string) {
    return key.replace(/^Arrow/, "") + (key.startsWith("Arrow") ? " arrow" : "");
  }
</script>

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div
    class="backdrop"
    transition:motionFade
    role="presentation"
    onclick={(event) => event.target === event.currentTarget && (open = false)}
  >
    <div
      class="dialog"
      in:motionFly
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      tabindex="-1"
      bind:this={dialog}
    >
      <h2>Keyboard shortcuts</h2>
      <ul>
        {#each actions as action (action.id)}
          <li>
            <span>{action.label}</span>
            <span class="keys">
              {#each action.keys as key (key)}<kbd>{keyLabel(key)}</kbd>{/each}
            </span>
          </li>
        {/each}
      </ul>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    background: var(--color-scrim);
  }

  .dialog {
    min-width: 320px;
    max-height: 80vh;
    overflow: auto;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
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
    padding: var(--space-1) var(--space-2);
    list-style: none;
  }

  li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-1) 0;
  }

  .keys {
    display: flex;
    gap: var(--space-1);
  }

  kbd {
    padding: 0 var(--space-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-page);
    font-family: inherit;
    font-size: var(--font-size);
  }
</style>
