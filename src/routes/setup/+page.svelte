<script lang="ts">
  import { onMount } from "svelte";
  import AuthShell from "#lib/layout/AuthShell.svelte";
  import type { PageProps } from "./$types";
  import { goto, replaceState } from "$app/navigation";
  import { page } from "$app/state";
  import { defaults, setError, superForm } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import * as v from "valibot";
  import { authClient, passwordClients, setInviteToken, setSetupToken } from "../../lib/auth-client";
  import type { SignInClient } from "../../lib/password-client";
  import { passwordSchema, usernameSchema } from "../../lib/password-policy";
  import { encodeContext, withoutInvite } from "../../lib/auth-context";

  let { data, client = passwordClients.access }: { data: PageProps["data"]; client?: SignInClient } = $props();

  onMount(() => {
    setInviteToken(data.invite);
    const clean = withoutInvite(new URL(page.url.href));
    if (clean) replaceState(clean, page.state);
    return () => {
      setInviteToken(undefined);
      setSetupToken(undefined);
    };
  });

  const schema = v.object({
    name: v.pipe(v.string(), v.trim(), v.minLength(1, "Enter a name")),
    setupToken: v.optional(v.string(), ""),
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
  const thrown = () => ({ error: {} as { message?: string } });
  let pending = $state<"passkey" | "password" | null>(null);
  const firstAccount = $derived(data.open && !data.invite);
  const lead = $derived(
    firstAccount
      ? "This first account owns the install and can invite others."
      : "You were invited to join this Magpie. Create your account to continue.",
  );

  const { form, errors, enhance } = superForm(defaults(valibot(schema)), {
    SPA: true,
    applyAction: false,
    validators: valibot(schema),
    onSubmit({ submitter }) {
      method = submitter?.getAttribute("value") === "password" ? "password" : "passkey";
      error = "";
      pending = method;
    },
    async onUpdate({ form }) {
      if (!form.valid) {
        pending = null;
        return;
      }
      if (data.setupTokenRequired && !form.data.setupToken.trim()) {
        setError(form, "setupToken", "Enter the setup token");
        pending = null;
        return;
      }
      setSetupToken(data.setupTokenRequired ? form.data.setupToken : undefined);
      const context = encodeContext({ name: form.data.name });
      if (method === "password") {
        const parsed = v.safeParse(passwordFields, form.data);
        if (!parsed.success) {
          for (const issue of parsed.issues) {
            const field = issue.path?.[0]?.key as "username" | "password";
            setError(form, field, issue.message);
          }
          pending = null;
          return;
        }
        const res = await client.signUp({ context, ...parsed.output }).catch(thrown);
        if (res?.error) {
          error = res.error.message ?? "Could not create the account";
          pending = null;
        } else await goto("/", { invalidateAll: true });
        return;
      }
      const res = await authClient.passkey.addPasskey({ context, createSession: true }).catch(thrown);
      if (res?.error) {
        error = res.error.message ?? "Passkey registration failed";
        pending = null;
      } else await goto("/", { invalidateAll: true });
    },
  });
</script>

{#if data.open}
  <AuthShell title="Create your account" {lead}>
    <form method="POST" use:enhance>
      <label>
        Name
        <input name="name" bind:value={$form.name} />
      </label>
      {#if $errors.name}<p class="error" role="alert">{$errors.name}</p>{/if}
      {#if data.setupTokenRequired}
        <label>
          Setup token
          <input name="setupToken" type="password" autocomplete="off" bind:value={$form.setupToken} />
        </label>
        {#if $errors.setupToken}<p class="error" role="alert">{$errors.setupToken}</p>{/if}
      {/if}
      <button name="method" value="passkey" disabled={pending !== null} aria-busy={pending === "passkey"}>
        Create with passkey
      </button>
      {#if data.passwordAuth}
        <hr />
        <label>
          Username
          <input name="username" autocomplete="username" bind:value={$form.username} />
        </label>
        {#if $errors.username}<p class="error" role="alert">{$errors.username}</p>{/if}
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
        {#if $errors.password}<p class="error" role="alert">{$errors.password}</p>{/if}
        <button
          class="secondary"
          name="method"
          value="password"
          bind:this={passwordButton}
          disabled={pending !== null}
          aria-busy={pending === "password"}>Create with password</button
        >
      {/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
    </form>
    {#snippet footer()}
      Already have an account? <a href="/login">Log in</a>
    {/snippet}
  </AuthShell>
{:else}
  <AuthShell title="Signup is closed">
    <p>New accounts need an invite link from an existing user.</p>
    {#snippet footer()}
      <a href="/login">Back to log in</a>
    {/snippet}
  </AuthShell>
{/if}
