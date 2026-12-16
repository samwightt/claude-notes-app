<script lang="ts">
  import { enhance } from "$app/forms";

  type Activity = {
    id: string;
    method: "passkey" | "password";
    success: boolean;
    device: string;
    createdAt: Date;
  };

  let { activity }: { activity: Activity[] } = $props();

  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
  const methodLabel = { passkey: "Passkey", password: "Password" };
</script>

<form method="POST" action="?/signOutEverywhere" use:enhance>
  <p>Sign out of every other device. Anyone using an old session has to sign in again.</p>
  <label class="check">
    <input type="checkbox" name="includeCurrent" />
    Also sign out of this device
  </label>
  <button class="secondary">Sign out everywhere</button>
</form>

{#if activity.length === 0}
  <p class="empty">No sign-ins recorded yet.</p>
{:else}
  <table>
    <thead>
      <tr>
        <th>When</th>
        <th>Result</th>
        <th>Method</th>
        <th>Device</th>
      </tr>
    </thead>
    <tbody>
      {#each activity as event (event.id)}
        <tr class:failed={!event.success}>
          <td>{dateFormat.format(event.createdAt)}</td>
          <td>{event.success ? "Signed in" : "Failed attempt"}</td>
          <td>{methodLabel[event.method]}</td>
          <td>{event.device}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{/if}

<style>
  form {
    margin-bottom: var(--space-3);
  }

  .check {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    margin-bottom: var(--space-2);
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

  tr.failed td {
    color: var(--color-error);
  }
</style>
