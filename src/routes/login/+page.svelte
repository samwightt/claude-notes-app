<script lang="ts">
  import { goto } from "$app/navigation";
  import { onMount } from "svelte";
  import { authClient } from "../../lib/auth-client";
  import { startConditionalSignIn } from "../../lib/conditional-sign-in";

  let error = $state("");

  const startAutofill = () =>
    startConditionalSignIn(authClient, () => goto("/", { invalidateAll: true }));

  onMount(() => {
    void startAutofill();
  });

  async function signIn() {
    const res = await authClient.signIn.passkey();
    if (res?.error) {
      error = res.error.message ?? "Sign in failed";
      void startAutofill();
    }
    else await goto("/", { invalidateAll: true });
  }
</script>

<div class="panel">
  <h1>Log in</h1>
  <div class="body">
    <label class="autofill">
      Passkey
      <input name="username" autocomplete="username webauthn" placeholder="Choose a saved passkey" />
    </label>
    <button onclick={signIn}>Sign in with passkey</button>
    {#if error}<p class="error">{error}</p>{/if}
    <p><a href="/setup">Create an account</a></p>
  </div>
</div>

<style>
  .panel {
    max-width: 320px;
    margin: 64px auto;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  h1 {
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

  button {
    padding: var(--space-1) var(--space-3);
  }

  .autofill {
    display: block;
    margin-bottom: var(--space-2);
  }

  .autofill input {
    display: block;
    width: 100%;
    box-sizing: border-box;
  }

  .error {
    color: var(--color-error);
  }
</style>
