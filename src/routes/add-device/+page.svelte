<script lang="ts">
  import { goto } from "$app/navigation";
  import AuthShell from "#lib/layout/AuthShell.svelte";
  import { authClient } from "#lib/auth-client.js";
  import { requireData, type PasskeyClient } from "#lib/passkeys.js";

  type Props = { client?: Pick<PasskeyClient, "add"> };
  let {
    client = {
      add: async (name) =>
        requireData(await authClient.passkey.addPasskey({ name }), "Could not add the passkey"),
    },
  }: Props = $props();

  let name = $state("This device");
  let pending = $state(false);
  let error = $state("");

  async function add(event: SubmitEvent) {
    event.preventDefault();
    if (pending) return;
    pending = true;
    error = "";
    const res = await client.add(name.trim() || "This device").catch(() => ({ error: {} }) as never);
    if (res?.error) {
      error = res.error.message ?? "Could not add the passkey";
      pending = false;
      return;
    }
    await goto("/", { invalidateAll: true });
  }
</script>

<svelte:head><title>Add a passkey · Magpie</title></svelte:head>

<AuthShell
  title="Add a passkey to this device"
  lead="You are signed in for a short time only. Add a passkey now to sign in here later."
>
  <form onsubmit={add}>
    <label>
      Passkey name
      <input name="name" bind:value={name} autocomplete="off" />
    </label>
    <button disabled={pending} aria-busy={pending}>Create passkey</button>
  </form>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#snippet footer()}
    <a href="/">Skip for now</a>
  {/snippet}
</AuthShell>
