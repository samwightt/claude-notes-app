<script lang="ts">
  import { onMount } from "svelte";
  import { enhance } from "$app/forms";
  import { registry } from "#lib/actions/registry.js";
  import {
    completePair,
    effectiveKeys,
    findConflict,
    type KnownAction,
    type Overrides,
  } from "#lib/actions/overrides.js";
  import { captureKey } from "#lib/actions/capture-key.js";
  import { keyName } from "#lib/actions/key-names.js";

  type Props = { overrides: Overrides; known?: () => KnownAction[] };
  let { overrides, known = () => registry.known() }: Props = $props();

  let actions = $state.raw<KnownAction[]>([]);
  let recording = $state<string>();
  let problem = $state<string>();
  let submit = $state<HTMLFormElement>();
  let actionId = $state("");
  let pendingKeys = $state<string[]>([]);

  const scopeLabels: Record<string, string> = {
    detail: "Image",
    note: "Notes",
    notifications: "Notifications",
    nav: "Navigation",
    grid: "Board",
    link: "Links",
    upload: "Uploads",
    toast: "Toasts",
    settings: "Settings",
    shortcuts: "Help",
    filmstrip: "Filmstrip",
    trash: "Trash",
    account: "Account",
    tags: "Tags",
    invites: "Invites",
    "name-form": "Settings",
  };
  const scopeOf = (id: string) => scopeLabels[id.split(".")[0]] ?? "General";

  const closesOnly = (action: KnownAction) =>
    action.keys.length > 0 && action.keys.every((key) => key === "Escape") && !(action.id in overrides);

  const groups = $derived.by(() => {
    const byScope = new Map<string, KnownAction[]>();
    for (const action of actions.filter((candidate) => !closesOnly(candidate))) {
      const scope = scopeOf(action.id);
      byScope.set(scope, [...(byScope.get(scope) ?? []), action]);
    }
    return [...byScope.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([scope, list]) => ({
        scope,
        actions: list.sort((a, b) => a.label.localeCompare(b.label)),
      }));
  });
  let expanded = $state(new Set<string>());
  let seeded = false;
  const hasOverrides = $derived(Object.keys(overrides).length > 0);

  function toggle(scope: string, open: boolean) {
    const next = new Set(expanded);
    if (open) next.add(scope);
    else next.delete(scope);
    expanded = next;
  }

  onMount(() => {
    const refresh = () => {
      actions = known();
      if (seeded) return;
      seeded = true;
      expanded = new Set(
        actions.filter((action) => action.id in overrides).map((action) => scopeOf(action.id)),
      );
    };
    refresh();
    return registry.subscribe(refresh);
  });

  function send(id: string, keys: string[]) {
    actionId = id;
    pendingKeys = keys;
    queueMicrotask(() => submit?.requestSubmit());
  }

  function startRecording(id: string) {
    problem = undefined;
    recording = id;
  }

  function onkeydown(event: KeyboardEvent) {
    if (!recording) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Escape" || event.key === "Tab") {
      recording = undefined;
      return;
    }
    const key = captureKey(event);
    if (!key) return;
    const keys = completePair([key]);
    const conflict = findConflict(actions, overrides, recording, keys);
    if (conflict) {
      problem = `${keys.map(keyName).join(" / ")} is already used by "${conflict.label}". Choose another key or rebind that action first.`;
      recording = undefined;
      return;
    }
    const id = recording;
    recording = undefined;
    problem = undefined;
    send(id, keys);
  }
</script>

<svelte:window
  onkeydowncapture={onkeydown}
  onclick={(event) => {
    if (recording && !(event.target as HTMLElement).closest?.("[data-recording]"))
      recording = undefined;
  }}
/>

<p class="hint">
  Choose Change, then press the new
  key (Escape or Tab cancels). Arrow keys come with their vim partner.
</p>

{#if problem}<p class="error" role="alert">{problem}</p>{/if}
<p class="status" aria-live="polite" data-testid="recording-status">{recording ? "Press the new key, or Escape to cancel." : ""}</p>

{#each groups as group (group.scope)}
  <details
    open={expanded.has(group.scope)}
    ontoggle={(event) => toggle(group.scope, event.currentTarget.open)}
  >
    <summary>{group.scope} <span class="count">{group.actions.length}</span></summary>
    <ul>
      {#each group.actions as action (action.id)}
        {@const keys = effectiveKeys(action, overrides)}
        <li>
          <span class="label">{action.label}</span>
          <span class="keys">
            {#each keys as key (key)}<kbd>{keyName(key)}</kbd>{/each}
          </span>
          <button
            type="button"
            class="secondary"
            aria-label={`Change shortcut for ${action.label}`}
            aria-pressed={recording === action.id}
            data-recording={recording === action.id ? "" : undefined}
            onclick={() => startRecording(action.id)}
          >
            {recording === action.id ? "Press a key…" : "Change"}
          </button>
          <button
            type="button"
            class="secondary"
            aria-label={`Reset shortcut for ${action.label}`}
            disabled={!(action.id in overrides)}
            onclick={() => send(action.id, [])}
          >
            Reset
          </button>
        </li>
      {/each}
    </ul>
  </details>
{/each}

<form method="POST" action="?/shortcutsReset" use:enhance>
  <button type="submit" class="secondary" disabled={!hasOverrides}>Reset all shortcuts</button>
</form>

<form method="POST" action="?/shortcut" use:enhance bind:this={submit} hidden>
  <input name="actionId" value={actionId} />
  {#each pendingKeys as key (key)}<input name="keys" value={key} />{/each}
</form>

<style>
  .hint,
  .status {
    margin: 0 0 var(--space-2);
    color: var(--color-text-muted);
  }

  .status {
    min-height: 1em;
  }

  details {
    border-top: 1px solid var(--color-border);
  }

  summary {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: 28px;
    cursor: pointer;
    font-weight: bold;
  }

  summary:focus-visible {
    outline: var(--focus-ring);
    outline-offset: -2px;
  }

  .count {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    font-weight: normal;
  }

  ul {
    margin: 0 0 var(--space-2);
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto auto;
    gap: var(--space-2);
    align-items: center;
    padding: var(--space-1) 0 var(--space-1) var(--space-3);
    border-top: 1px solid var(--color-border-light);
  }

  .keys {
    display: inline-flex;
    gap: var(--space-1);
  }

  @media (max-width: 640px) {
    li {
      grid-template-columns: minmax(0, 1fr) auto auto;
    }

    .label {
      grid-column: 1 / -1;
    }
  }

  @media (pointer: coarse) {
    summary {
      min-height: var(--touch-target);
    }
  }
</style>
