<script lang="ts">
  import type { SuperValidated } from "sveltekit-superforms";
  import type { Theme } from "../../lib/theme";
  import { invalidateAll } from "$app/navigation";
  import { authClient } from "#lib/auth-client.js";
  import { requireData, type PasskeyClient, type PasskeyRow } from "#lib/passkeys.js";
  import PasskeySettings from "./PasskeySettings.svelte";
  import SettingsSection from "./SettingsSection.svelte";
  import ThemeSetting from "./ThemeSetting.svelte";

  type Props = {
    data: { passkeys: PasskeyRow[]; themeForm: SuperValidated<{ theme: Theme }> };
    client?: PasskeyClient;
  };

  const defaultClient: PasskeyClient = {
    add: async (name) =>
      requireData(await authClient.passkey.addPasskey({ name }), "Could not add the passkey"),
    rename: async (id, name) =>
      requireData(await authClient.passkey.updatePasskey({ id, name }), "Could not rename the passkey"),
    remove: async (id) =>
      requireData(await authClient.passkey.deletePasskey({ id }), "Could not remove the passkey"),
  };

  let { data, client = defaultClient }: Props = $props();

  const sections = [
    { id: "appearance", title: "Appearance" },
    { id: "passkeys", title: "Passkeys" },
  ];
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
  <SettingsSection id="passkeys" title="Passkeys">
    <PasskeySettings passkeys={data.passkeys} {client} refresh={() => invalidateAll()} />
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
    min-height: var(--touch-target);
    padding: 0 var(--space-2);
  }

  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
