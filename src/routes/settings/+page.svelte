<script lang="ts">
  import type { ComponentProps } from "svelte";
  import type { SuperValidated } from "sveltekit-superforms";
  import type { Theme } from "../../lib/theme";
  import { invalidateAll } from "$app/navigation";
  import { authClient, passwordClients } from "#lib/auth-client.js";
  import type { PasswordClient } from "#lib/password-client.js";
  import { requireData, type PasskeyClient, type PasskeyRow } from "#lib/passkeys.js";
  import KeyboardSettings from "./KeyboardSettings.svelte";
  import PasskeySettings from "./PasskeySettings.svelte";
  import PasswordSettings from "./PasswordSettings.svelte";
  import StorageUsage from "./StorageUsage.svelte";
  import SignInActivity from "./SignInActivity.svelte";
  import SettingsSection from "./SettingsSection.svelte";
  import ThemeSetting from "./ThemeSetting.svelte";

  type Props = {
    data: {
      passkeys: PasskeyRow[];
      themeForm: SuperValidated<{ theme: Theme }>;
      shortcuts?: Record<string, string[]>;
      password: { enabled: boolean; username: string | null; hasPassword: boolean };
      activity: ComponentProps<typeof SignInActivity>["activity"];
      usage: ComponentProps<typeof StorageUsage>["usage"];
    };
    client?: PasskeyClient;
    passwordClient?: PasswordClient;
  };

  const defaultClient: PasskeyClient = {
    add: async (name) =>
      requireData(await authClient.passkey.addPasskey({ name }), "Could not add the passkey"),
    rename: async (id, name) =>
      requireData(await authClient.passkey.updatePasskey({ id, name }), "Could not rename the passkey"),
    remove: async (id) =>
      requireData(await authClient.passkey.deletePasskey({ id }), "Could not remove the passkey"),
  };

  let { data, client = defaultClient, passwordClient = passwordClients.settings }: Props = $props();

  const sections = $derived([
    { id: "appearance", title: "Appearance" },
    { id: "keyboard", title: "Keyboard" },
    { id: "passkeys", title: "Passkeys" },
    { id: "status", title: "System status" },
    ...(data.password.enabled ? [{ id: "password", title: "Password" }] : []),
    { id: "storage", title: "Storage" },
    { id: "activity", title: "Sign-in activity" },
  ]);
</script>

<svelte:head><title>Settings · Magpie</title></svelte:head>

<h1>Settings</h1>

<nav aria-label="Settings sections">
  {#each sections as section (section.id)}
    <a href="#{section.id}">{section.title}</a>
  {/each}
</nav>

<div class="sections">
  <SettingsSection id="appearance" title="Appearance">
    <ThemeSetting data={data.themeForm} />
  </SettingsSection>
  <SettingsSection id="keyboard" title="Keyboard">
    <KeyboardSettings overrides={data.shortcuts ?? {}} />
  </SettingsSection>
  <SettingsSection id="passkeys" title="Passkeys">
    <PasskeySettings
      passkeys={data.passkeys}
      {client}
      canRemoveLast={data.password.enabled && data.password.hasPassword}
      refresh={() => invalidateAll()}
    />
  </SettingsSection>
  <SettingsSection id="status" title="System status">
    <p class="status-link"><a href="/settings/status">Background job status</a></p>
  </SettingsSection>
  {#if data.password.enabled}
    <SettingsSection id="password" title="Password">
      <PasswordSettings
        username={data.password.username}
        hasPassword={data.password.hasPassword}
        passkeyCount={data.passkeys.length}
        client={passwordClient}
        refresh={() => invalidateAll()}
      />
    </SettingsSection>
  {/if}
  <SettingsSection id="storage" title="Storage">
    <StorageUsage usage={data.usage} />
  </SettingsSection>
  <SettingsSection id="activity" title="Sign-in activity">
    <SignInActivity activity={data.activity} />
  </SettingsSection>
</div>

<style>
  h1 {
    margin: 0 0 var(--space-2);
    font-size: var(--font-size-large);
  }

  nav {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-bottom: var(--space-2);
  }

  nav a {
    display: inline-flex;
    align-items: center;
    padding: 0 var(--space-2);
  }

  .status-link {
    margin: 0;
  }

  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
