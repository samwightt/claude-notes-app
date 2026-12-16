<script lang="ts">
  import { defaults, superForm } from "sveltekit-superforms";
  import { valibot } from "sveltekit-superforms/adapters";
  import * as v from "valibot";
  import type { PasswordClient, PasswordResult } from "#lib/password-client.js";
  import { passwordSchema, usernameSchema, MIN_PASSWORD_LENGTH } from "#lib/password-policy.js";
  import { toasts as sharedToasts } from "#lib/toast/toasts.svelte.js";

  type Props = {
    username: string | null;
    hasPassword: boolean;
    passkeyCount: number;
    client: PasswordClient;
    refresh: () => unknown;
    toasts?: Pick<typeof sharedToasts, "success" | "error">;
  };
  let { username, hasPassword, passkeyCount, client, refresh, toasts = sharedToasts }: Props =
    $props();

  let removing = $state(false);
  const canRemove = $derived(passkeyCount > 0);

  async function run(action: () => Promise<PasswordResult>, ok: string, fail: string) {
    try {
      const res = await action();
      if (res?.error) {
        toasts.error(res.error.message || fail);
        return false;
      }
      toasts.success(ok);
      await refresh();
      return true;
    } catch {
      toasts.error(fail);
      return false;
    }
  }

  const setSchema = v.object({ username: usernameSchema, newPassword: passwordSchema });
  const changeSchema = v.object({ currentPassword: v.pipe(v.string(), v.minLength(1, "Enter your current password")), newPassword: passwordSchema });
  const removeSchema = v.object({ currentPassword: v.pipe(v.string(), v.minLength(1, "Enter your current password")) });

  const setForm = superForm(defaults({ username: "", newPassword: "" }, valibot(setSchema)), {
    SPA: true,
    applyAction: false,
    validators: valibot(setSchema),
    async onUpdate({ form }) {
      if (!form.valid) return;
      await run(() => client.set(form.data), "Password set", "Could not set the password");
    },
  });
  const changeForm = superForm(
    defaults({ currentPassword: "", newPassword: "" }, valibot(changeSchema)),
    {
      SPA: true,
      applyAction: false,
      resetForm: true,
      validators: valibot(changeSchema),
      async onUpdate({ form }) {
        if (!form.valid) return;
        await run(() => client.set(form.data), "Password changed", "Could not change the password");
      },
    },
  );
  const removeForm = superForm(defaults({ currentPassword: "" }, valibot(removeSchema)), {
    SPA: true,
    applyAction: false,
    validators: valibot(removeSchema),
    async onUpdate({ form }) {
      if (!form.valid) return;
      if (await run(() => client.remove(form.data.currentPassword), "Password removed", "Could not remove the password")) {
        removing = false;
      }
    },
  });

  const { form: setData, errors: setErrors, enhance: setEnhance } = setForm;
  const { form: changeData, errors: changeErrors, enhance: changeEnhance } = changeForm;
  const { form: removeData, errors: removeErrors, enhance: removeEnhance } = removeForm;
</script>

{#if !hasPassword}
  <p class="note">
    Sign in with a username and password as well as a passkey. Use at least {MIN_PASSWORD_LENGTH}
    characters.
  </p>
  <form method="POST" use:setEnhance aria-label="Set a password">
    <label>
      Username
      <input class="block-input" name="username" autocomplete="username" bind:value={$setData.username} />
    </label>
    {#if $setErrors.username}<p class="error" role="alert">{$setErrors.username}</p>{/if}
    <label>
      New password
      <input class="block-input"
        name="newPassword"
        type="password"
        autocomplete="new-password"
        bind:value={$setData.newPassword}
      />
    </label>
    {#if $setErrors.newPassword}<p class="error" role="alert">{$setErrors.newPassword}</p>{/if}
    <button>Set password</button>
  </form>
{:else}
  <p>Signed in with the username <strong>{username}</strong>.</p>
  <form method="POST" use:changeEnhance aria-label="Change your password">
    <label>
      Current password
      <input class="block-input"
        name="currentPassword"
        type="password"
        autocomplete="current-password"
        bind:value={$changeData.currentPassword}
      />
    </label>
    {#if $changeErrors.currentPassword}
      <p class="error" role="alert">{$changeErrors.currentPassword}</p>
    {/if}
    <label>
      New password
      <input class="block-input"
        name="newPassword"
        type="password"
        autocomplete="new-password"
        bind:value={$changeData.newPassword}
      />
    </label>
    {#if $changeErrors.newPassword}<p class="error" role="alert">{$changeErrors.newPassword}</p>{/if}
    <button>Change password</button>
  </form>

  <div class="remove">
    {#if removing}
      <form method="POST" use:removeEnhance aria-label="Confirm removing your password">
        <label>
          Current password
          <input class="block-input"
            name="currentPassword"
            type="password"
            autocomplete="current-password"
            bind:value={$removeData.currentPassword}
          />
        </label>
        <button class="danger">Remove password</button>
        <button type="button" class="secondary" onclick={() => (removing = false)}>Cancel</button>
        {#if $removeErrors.currentPassword}
          <p class="error" role="alert">{$removeErrors.currentPassword}</p>
        {/if}
      </form>
    {:else}
      {#if !canRemove}
        <p id="last-method-note" class="note">
          This is your only way to sign in. Add a passkey before removing the password.
        </p>
      {:else}
        <p class="note">Removing the password leaves your passkeys as the only way to sign in.</p>
      {/if}
      <button
        type="button"
        class="danger"
        disabled={!canRemove}
        aria-describedby={canRemove ? undefined : "last-method-note"}
        onclick={() => (removing = true)}
      >
        Remove password
      </button>
    {/if}
  </div>
{/if}

<style>
  form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
    align-items: end;
    gap: var(--space-3);
    margin-bottom: var(--space-4);
  }

  label {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  form > button,
  .remove form > .secondary {
    justify-self: start;
  }

  .remove {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border);
  }

  .remove form {
    margin-bottom: 0;
  }

  .note {
    margin: 0 0 var(--space-3);
    color: var(--color-text-muted);
  }

  .error {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--color-error);
  }
</style>
