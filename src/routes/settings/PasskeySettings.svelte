<script lang="ts">
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { describePasskey, formatCreated, type PasskeyClient, type PasskeyRow } from "#lib/passkeys.js";
  import { toasts as sharedToasts } from "#lib/toast/toasts.svelte.js";
  import NameForm from "./NameForm.svelte";

  type Props = {
    passkeys: PasskeyRow[];
    client: PasskeyClient;
    refresh: () => unknown;
    toasts?: Pick<typeof sharedToasts, "success" | "error">;
  };
  let { passkeys, client, refresh, toasts = sharedToasts }: Props = $props();

  let adding = $state(false);
  let renaming = $state<string | null>(null);
  let removing = $state<string | null>(null);
  let busy = $state(false);

  const onlyOne = $derived(passkeys.length <= 1);
  const label = (row: PasskeyRow) => row.name || "Unnamed passkey";

  async function run(action: () => Promise<{ error?: { message?: string } | null } | null | undefined>, ok: string, fail: string) {
    busy = true;
    try {
      const res = await action();
      if (res?.error) {
        toasts.error(res.error.message || fail);
        return false;
      }
      toasts.success(ok);
      await refresh();
      return true;
    } catch {
      toasts.error(fail);
      return false;
    } finally {
      busy = false;
    }
  }

  async function add(name: string) {
    if (await run(() => client.add(name), "Passkey added", "Could not add the passkey")) adding = false;
  }

  async function rename(id: string, name: string) {
    if (await run(() => client.rename(id, name), "Passkey renamed", "Could not rename the passkey"))
      renaming = null;
  }

  async function remove(id: string) {
    if (await run(() => client.remove(id), "Passkey removed", "Could not remove the passkey"))
      removing = null;
  }

  useActions(() => [
    {
      id: "settings.passkey.add",
      label: "Add a passkey",
      keys: ["a"],
      enabled: () => !adding && renaming === null && removing === null,
      run: () => (adding = true),
    },
    {
      id: "settings.passkey.cancel",
      label: "Cancel passkey edit",
      keys: ["Escape"],
      enabled: () => adding || renaming !== null || removing !== null,
      run: () => {
        adding = false;
        renaming = null;
        removing = null;
      },
    },
  ]);
</script>

<ul>
  {#each passkeys as row (row.id)}
    <li>
      <div class="info">
        <strong>{label(row)}</strong>
        <span class="meta">Added {formatCreated(row.createdAt)} · {describePasskey(row)}</span>
      </div>
      {#if renaming === row.id}
        <NameForm
          label="New name for {label(row)}"
          submitLabel="Save"
          initial={row.name ?? ""}
          {busy}
          onsubmit={(name) => rename(row.id, name)}
          oncancel={() => (renaming = null)}
        />
      {:else if removing === row.id}
        <div class="confirm" role="group" aria-label="Confirm removing {label(row)}">
          <span>Remove {label(row)}? You won't be able to sign in with it.</span>
          <button type="button" disabled={busy} onclick={() => remove(row.id)}>Remove passkey</button>
          <button type="button" class="plain" onclick={() => (removing = null)}>Cancel</button>
        </div>
      {:else}
        <div class="actions">
          <button type="button" onclick={() => (renaming = row.id)}>
            Rename<span class="sr"> {label(row)}</span>
          </button>
          <button
            type="button"
            disabled={onlyOne}
            aria-describedby={onlyOne ? "last-passkey-note" : undefined}
            onclick={() => (removing = row.id)}
          >
            Remove<span class="sr"> {label(row)}</span>
          </button>
        </div>
      {/if}
    </li>
  {:else}
    <li>No passkeys yet.</li>
  {/each}
</ul>

{#if onlyOne && passkeys.length === 1}
  <p id="last-passkey-note" class="note">
    This is your only passkey, so it can't be removed. Add another one first.
  </p>
{/if}

{#if adding}
  <NameForm
    label="Name for the new passkey"
    submitLabel="Create passkey"
    {busy}
    onsubmit={add}
    oncancel={() => (adding = false)}
  />
{:else}
  <button type="button" class="add" onclick={() => (adding = true)}>Add passkey</button>
{/if}

<style>
  ul {
    list-style: none;
    margin: 0 0 var(--space-2);
    padding: 0;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-2) 0;
  }

  li + li {
    border-top: 1px solid var(--color-border);
  }

  .info {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .meta,
  .note {
    color: var(--color-text-muted);
  }

  .note {
    margin: 0 0 var(--space-2);
  }

  .actions,
  .confirm {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  button {
    min-height: var(--touch-target);
    padding: 0 var(--space-3);
  }

  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .plain {
    background: none;
    border: none;
    color: inherit;
    font-weight: normal;
    text-decoration: underline;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
