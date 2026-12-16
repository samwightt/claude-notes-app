<script lang="ts">
  import { goto } from "$app/navigation";
  import AuthShell from "#lib/layout/AuthShell.svelte";
  import { deviceLinkClient, type DeviceLinkClient } from "#lib/auth-client.js";

  type Props = {
    data: { token: string; usable: boolean };
    client?: DeviceLinkClient;
  };
  let { data, client = deviceLinkClient }: Props = $props();

  let pending = $state(false);
  let error = $state("");

  async function signIn() {
    if (pending) return;
    pending = true;
    error = "";
    const res = await client.redeem(data.token).catch(() => ({ error: {} }) as never);
    if (res?.error) {
      error = res.error.message ?? "This link is invalid or has expired.";
      pending = false;
      return;
    }
    await goto("/add-device", { invalidateAll: true });
  }
</script>

<svelte:head><title>Sign in with a link · Magpie</title></svelte:head>

<AuthShell title="Sign in with a link">
  {#if data.usable}
    <p>
      Sign in on this device, then add a passkey so you can sign in here later. The link stops
      working once you continue.
    </p>
    <button type="button" onclick={signIn} disabled={pending} aria-busy={pending}>
      Sign in on this device
    </button>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
  {:else}
    <p role="alert">
      This link is invalid or has expired. Create a new one from Settings on a device where you
      are signed in.
    </p>
    <a class="button secondary" href="/login">Go to log in</a>
  {/if}
</AuthShell>
