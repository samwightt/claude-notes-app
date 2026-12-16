<script lang="ts">
  import { enhance } from "$app/forms";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";

  let { form, data } = $props();

  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
  let selected = $state(0);
  let revokeForms: Record<string, HTMLFormElement | undefined> = {};

  const selectedIndex = $derived(Math.min(selected, data.invites.length - 1));
  const current = $derived(data.invites[selectedIndex]);

  useActions(() => [
    {
      id: "invites.next",
      label: "Select next invite",
      keys: arrowAndVim.down,
      run: () => (selected = Math.min(selected + 1, data.invites.length - 1)),
      enabled: () => data.invites.length > 0,
    },
    {
      id: "invites.previous",
      label: "Select previous invite",
      keys: arrowAndVim.up,
      run: () => (selected = Math.max(selected - 1, 0)),
      enabled: () => data.invites.length > 0,
    },
    {
      id: "invites.revoke",
      label: "Revoke selected invite",
      keys: ["x"],
      run: () => current && revokeForms[current.id]?.requestSubmit(),
      enabled: () => current?.status === "pending",
    },
  ]);
</script>

<section class="panel">
  <h2>Invite a user</h2>
  <div class="body">
    <p>An invite link lets one person create an account. It works once and expires in 7 days.</p>
    <form method="POST" action="?/create" use:enhance>
      <button>Create invite link</button>
    </form>
    {#if form?.link}
      <p>Copy this link now. It is not shown again.</p>
      <input class="block-input" readonly value={form.link} onfocus={(e) => e.currentTarget.select()} />
    {/if}
  </div>
</section>

<section class="panel list">
  <h2>Invites</h2>
  {#if data.invites.length === 0}
    <p class="body">No invites yet.</p>
  {:else}
    <table>
      <thead>
        <tr>
          <th>Status</th>
          <th>Created</th>
          <th>Expires</th>
          <th>Used by</th>
          <th><span class="visually-hidden">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        {#each data.invites as invite, index (invite.id)}
          <tr class:selected={index === selectedIndex} onclick={() => (selected = index)}>
            <td data-status={invite.status}>{invite.status}</td>
            <td>{dateFormat.format(invite.createdAt)}</td>
            <td>{dateFormat.format(invite.expiresAt)}</td>
            <td>{invite.usedByName ?? ""}</td>
            <td>
              {#if invite.status === "pending"}
                <form
                  method="POST"
                  action="?/revoke"
                  use:enhance
                  bind:this={revokeForms[invite.id]}
                >
                  <input type="hidden" name="id" value={invite.id} />
                  <button class="secondary">Revoke</button>
                </form>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</section>

<style>
  .list {
    margin-top: var(--space-3);
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: var(--space-1) var(--space-2);
    text-align: left;
    border-bottom: 1px solid var(--color-border);
  }

  tr.selected td {
    background: var(--color-surface-raised);
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .panel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  h2 {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
    font-size: var(--font-size);
  }

  .body {
    padding: var(--space-3);
  }
</style>
