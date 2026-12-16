<script lang="ts">
  import { onMount } from "svelte";
  import type { PageProps } from "./$types";
  import { goto, replaceState } from "$app/navigation";
  import { page } from "$app/state";
  import { defaults, setError, superForm } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import * as v from "valibot";
  import { authClient, passwordClients, setInviteToken } from "../../lib/auth-client";
  import type { SignInClient } from "../../lib/password-client";
  import { passwordSchema, usernameSchema } from "../../lib/password-policy";
  import { encodeContext, withoutInvite } from "../../lib/auth-context";

  let { data, client = passwordClients.access }: { data: PageProps["data"]; client?: SignInClient } = $props();

  onMount(() => {
    setInviteToken(data.invite);
    const clean = withoutInvite(new URL(page.url.href));
    if (clean) replaceState(clean, page.state);
    return () => setInviteToken(undefined);
  });

  const schema = v.object({
    name: v.pipe(v.string(), v.trim(), v.minLength(1, "Enter a name")),
    username: v.optional(v.string(), ""),
    password: v.optional(v.string(), ""),
  });
  const passwordFields = v.object({ username: usernameSchema, password: passwordSchema });

  let error = $state("");
  let passwordButton: HTMLButtonElement | undefined = $state();

  function submitWithPassword(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    (event.currentTarget as HTMLInputElement).form?.requestSubmit(passwordButton);
  }
  let method = $state<"passkey" | "password">("passkey");

  const { form, errors, enhance } = superForm(defaults(valibot(schema)), {
    SPA: true,
    applyAction: false,
    validators: valibot(schema),
    onSubmit({ submitter }) {
      method = submitter?.getAttribute("value") === "password" ? "password" : "passkey";
      error = "";
    },
    async onUpdate({ form }) {
      if (!form.valid) return;
      const context = encodeContext({ name: form.data.name });
      if (method === "password") {
        const parsed = v.safeParse(passwordFields, form.data);
        if (!parsed.success) {
          for (const issue of parsed.issues) {
            const field = issue.path?.[0]?.key as "username" | "password";
            setError(form, field, issue.message);
          }
          return;
        }
        const res = await client.signUp({ context, ...parsed.output });
        if (res?.error) error = res.error.message ?? "Could not create the account";
        else await goto("/", { invalidateAll: true });
        return;
      }
      const res = await authClient.passkey.addPasskey({ context, createSession: true });
      if (res?.error) error = res.error.message ?? "Passkey registration failed";
      else await goto("/", { invalidateAll: true });
    },
  });
</script>

{#if data.open}
  <form class="panel" method="POST" use:enhance>
    <h1>Create your account</h1>
    <div class="body">
      <label>
        Name
        <input name="name" bind:value={$form.name} />
      </label>
      {#if $errors.name}<p class="error">{$errors.name}</p>{/if}
      <button name="method" value="passkey">Create with passkey</button>
      {#if data.passwordAuth}
        <hr />
        <label>
          Username
          <input name="username" autocomplete="username" bind:value={$form.username} />
        </label>
        {#if $errors.username}<p class="error">{$errors.username}</p>{/if}
        <label>
          Password
          <input
            name="password"
            type="password"
            autocomplete="new-password"
            bind:value={$form.password}
            onkeydown={submitWithPassword}
          />
        </label>
        {#if $errors.password}<p class="error">{$errors.password}</p>{/if}
        <button name="method" value="password" bind:this={passwordButton}>Create with password</button>
      {/if}
      {#if error}<p class="error">{error}</p>{/if}
    </div>
  </form>
{:else}
  <div class="panel">
    <h1>Signup is closed</h1>
    <div class="body">
      <p>New accounts need an invite link from an existing user.</p>
      <p><a href="/login">Back to log in</a></p>
    </div>
  </div>
{/if}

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

  input {
    display: block;
    width: 100%;
    box-sizing: border-box;
    margin: var(--space-1) 0 var(--space-2);
  }

  hr {
    border: 0;
    border-top: 1px solid var(--color-border);
    margin: var(--space-3) 0;
  }

  .error {
    color: var(--color-error);
  }
</style>
