<script lang="ts">
  import { goto } from "$app/navigation";
  import AuthShell from "#lib/layout/AuthShell.svelte";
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
  const thrown = () => ({ error: {} as { message?: string } });
  let pending = $state<"passkey" | "password" | null>(null);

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
      pending = "password";
      const res = await client.signIn(form.data).catch(thrown);
      if (res?.error) {
        error = res.error.message ?? "Sign in failed";
        pending = null;
      } else await goto("/", { invalidateAll: true });
    },
  });

  const startAutofill = () =>
    startConditionalSignIn(authClient, () => goto("/", { invalidateAll: true }));

  onMount(() => {
    void startAutofill();
  });

  async function signIn() {
    if (pending) return;
    error = "";
    pending = "passkey";
    const res = await authClient.signIn.passkey().catch(thrown);
    if (res?.error) {
      error = res.error.message ?? "Sign in failed";
      pending = null;
      void startAutofill();
    } else await goto("/", { invalidateAll: true });
  }
</script>

<AuthShell title="Log in">
  {#if data.passwordAuth}
    <form method="POST" use:enhance>
      <label>
        Username
        <input name="username" autocomplete="username webauthn" bind:value={$form.username} />
      </label>
      {#if $errors.username}<p class="error" role="alert">{$errors.username}</p>{/if}
      <label>
        Password
        <input name="password" type="password" autocomplete="current-password" bind:value={$form.password} />
      </label>
      {#if $errors.password}<p class="error" role="alert">{$errors.password}</p>{/if}
      <button disabled={pending !== null} aria-busy={pending === "password"}>Sign in</button>
    </form>
    <hr />
  {:else}
    <label>
      Passkey
      <input name="username" autocomplete="username webauthn" placeholder="Choose a saved passkey" />
    </label>
  {/if}
  <button type="button" class:secondary={data.passwordAuth} onclick={signIn} disabled={pending !== null} aria-busy={pending === "passkey"}>
    Sign in with passkey
  </button>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#snippet footer()}
    New here? <a href="/setup">Create an account</a>
  {/snippet}
</AuthShell>
