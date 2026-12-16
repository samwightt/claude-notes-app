<script lang="ts">
  import { goto } from "$app/navigation";
  import { authClient } from "../../lib/auth-client";

  let error = $state("");

  async function signIn() {
    const res = await authClient.signIn.passkey();
    if (res?.error) error = res.error.message ?? "Sign in failed";
    else await goto("/", { invalidateAll: true });
  }
</script>

<div class="panel">
  <h1>Log in</h1>
  <button onclick={signIn}>Sign in with passkey</button>
  {#if error}<p class="error">{error}</p>{/if}
  <p><a href="/setup">Create an account</a></p>
</div>

<style>
  .panel {
    max-width: 320px;
    margin: 64px auto;
    border: 1px solid var(--color-border);
    background: var(--color-surface);
    padding: var(--space-4);
  }

  h1 {
    margin: 0 0 var(--space-3);
    font-size: 13px;
  }

  button {
    background: var(--color-brand);
    color: var(--color-brand-contrast);
    border: 0;
    padding: var(--space-1) var(--space-3);
  }

  .error {
    color: var(--color-error);
  }
</style>
