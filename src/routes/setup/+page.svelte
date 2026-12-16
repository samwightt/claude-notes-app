<script lang="ts">
  import { onMount } from "svelte";
  import { goto, replaceState } from "$app/navigation";
  import { page } from "$app/state";
  import { defaults, superForm } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import * as v from "valibot";
  import { authClient, setInviteToken } from "../../lib/auth-client";
  import { encodeContext, withoutInvite } from "../../lib/auth-context";

  let { data } = $props();

  onMount(() => {
    setInviteToken(data.invite);
    const clean = withoutInvite(new URL(page.url.href));
    if (clean) replaceState(clean, page.state);
    return () => setInviteToken(undefined);
  });

  const schema = v.object({
    name: v.pipe(v.string(), v.trim(), v.minLength(1, "Enter a name")),
  });

  let error = $state("");

  const { form, errors, enhance } = superForm(defaults(valibot(schema)), {
    SPA: true,
    applyAction: false,
    validators: valibot(schema),
    async onUpdate({ form }) {
      if (!form.valid) return;
      const context = encodeContext({ name: form.data.name });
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
      <button>Create with passkey</button>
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
    padding: var(--space-1);
  }

  button {
    padding: var(--space-1) var(--space-3);
  }

  .error {
    color: var(--color-error);
  }
</style>
