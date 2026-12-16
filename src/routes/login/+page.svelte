<script lang="ts">
  import { goto } from "$app/navigation";
  import { onMount } from "svelte";
  import { defaults, superForm } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import * as v from "valibot";
  import { authClient, passwordClients } from "../../lib/auth-client";
  import type { SignInClient } from "../../lib/password-client";
  import { startConditionalSignIn } from "../../lib/conditional-sign-in";

  type Props = { data?: { passwordAuth: boolean }; client?: SignInClient };
  let { data = { passwordAuth: false }, client = passwordClients.access }: Props = $props();

  let error = $state("");

  const schema = v.object({
    username: v.pipe(v.string(), v.trim(), v.minLength(1, "Enter your username")),
    password: v.pipe(v.string(), v.minLength(1, "Enter your password")),
  });

  const { form, errors, enhance } = superForm(defaults(valibot(schema)), {
    SPA: true,
    applyAction: false,
    validators: valibot(schema),
    async onUpdate({ form }) {
      if (!form.valid) return;
      error = "";
      const res = await client.signIn(form.data);
      if (res?.error) error = res.error.message ?? "Sign in failed";
      else await goto("/", { invalidateAll: true });
    },
  });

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
    {#if data.passwordAuth}
      <form method="POST" use:enhance>
        <label class="field">
          Username
          <input
            name="username"
            autocomplete="username webauthn"
            placeholder="Choose a saved passkey"
            bind:value={$form.username}
          />
        </label>
        {#if $errors.username}<p class="error" role="alert">{$errors.username}</p>{/if}
        <label class="field">
          Password
          <input
            name="password"
            type="password"
            autocomplete="current-password"
            bind:value={$form.password}
          />
        </label>
        {#if $errors.password}<p class="error" role="alert">{$errors.password}</p>{/if}
        <button>Sign in</button>
      </form>
      <hr />
    {:else}
      <label class="field">
        Passkey
        <input
          name="username"
          autocomplete="username webauthn"
          placeholder="Choose a saved passkey"
        />
      </label>
    {/if}
    <button type="button" onclick={signIn}>Sign in with passkey</button>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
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

  .field {
    display: block;
    margin-bottom: var(--space-2);
  }

  hr {
    border: 0;
    border-top: 1px solid var(--color-border);
    margin: var(--space-3) 0;
  }

  .field input {
    display: block;
    width: 100%;
    box-sizing: border-box;
  }

  .error {
    color: var(--color-error);
  }
</style>
