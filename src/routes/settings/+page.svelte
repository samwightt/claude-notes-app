<script lang="ts">
  import type { ComponentProps } from "svelte";
  import type { SuperValidated } from "sveltekit-superforms";
  import type { Theme } from "../../lib/theme";
  import { invalidateAll } from "$app/navigation";
  import { authClient, passwordClients } from "#lib/auth-client.js";
  import type { PasswordClient } from "#lib/password-client.js";
  import { requireData, type PasskeyClient, type PasskeyRow } from "#lib/passkeys.js";
  import DeviceLinkSettings from "./DeviceLinkSettings.svelte";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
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
      deviceLinks?: { id: string; createdAt: string; expiresAt: string }[];
      themeForm: SuperValidated<{ theme: Theme }>;
      shortcuts?: Record<string, string[]>;
      password: { enabled: boolean; username: string | null; hasPassword: boolean };
      activity: ComponentProps<typeof SignInActivity>["activity"];
      usage: ComponentProps<typeof StorageUsage>["usage"];
    };
    form?: { deviceLink?: { url: string; expiresAt: string } } | null;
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

  let { data, form = null, client = defaultClient, passwordClient = passwordClients.settings }: Props = $props();

  const sections = $derived([
    { id: "appearance", title: "Appearance" },
    { id: "keyboard", title: "Keyboard" },
    { id: "passkeys", title: "Passkeys" },
    { id: "devices", title: "Other devices" },
    ...(data.password.enabled ? [{ id: "password", title: "Password" }] : []),
    { id: "storage", title: "Storage" },
    { id: "activity", title: "Sign-in activity" },
  ]);

  const ids = $derived(sections.map((section) => section.id));
  // svelte-ignore state_referenced_locally
  let current = $state(form?.deviceLink ? "devices" : "appearance");
  let strip = $state<HTMLElement>();
  let moreAfter = $state(false);

  function select(id: string, focus = false) {
    if (!ids.includes(id)) return;
    current = id;
    history.replaceState(history.state, "", `#${id}`);
    if (focus) document.getElementById(`tab-${id}`)?.focus();
  }

  function step(delta: number) {
    const index = ids.indexOf(current);
    select(ids[(index + delta + ids.length) % ids.length], true);
  }

  function measure() {
    if (!strip) return;
    moreAfter = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1;
  }

  $effect(() => {
    const hash = location.hash.slice(1);
    if (ids.includes(hash)) current = hash;
  });

  $effect(() => {
    void current;
    document.getElementById(`tab-${current}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    measure();
  });

  useActions(() => [
    {
      id: "settings.tab.previous",
      label: "Previous settings tab",
      keys: arrowAndVim.left,
      run: () => step(-1),
    },
    {
      id: "settings.tab.next",
      label: "Next settings tab",
      keys: arrowAndVim.right,
      run: () => step(1),
    },
  ]);
</script>

<svelte:window
  onhashchange={() => select(location.hash.slice(1))}
  onresize={measure}
/>

<svelte:head><title>Settings · Magpie</title></svelte:head>

<h1>Settings</h1>

<nav aria-label="Settings sections" class:more={moreAfter} bind:this={strip} onscroll={measure}>
  <div role="tablist" aria-label="Settings sections">
    {#each sections as section (section.id)}
      <button
        type="button"
        role="tab"
        id="tab-{section.id}"
        aria-controls={section.id}
        aria-selected={current === section.id}
        tabindex={current === section.id ? 0 : -1}
        onclick={() => select(section.id)}>{section.title}</button
      >
    {/each}
  </div>
</nav>

<div class="sections">
  {#if current === "appearance"}
  <SettingsSection id="appearance" title="Appearance">
    <ThemeSetting data={data.themeForm} />
  </SettingsSection>
  {/if}
  {#if current === "keyboard"}
  <SettingsSection id="keyboard" title="Keyboard">
    <KeyboardSettings overrides={data.shortcuts ?? {}} />
  </SettingsSection>
  {/if}
  {#if current === "passkeys"}
  <SettingsSection id="passkeys" title="Passkeys">
    <PasskeySettings
      passkeys={data.passkeys}
      {client}
      canRemoveLast={data.password.enabled && data.password.hasPassword}
      refresh={() => invalidateAll()}
    />
  </SettingsSection>
  {/if}
  {#if current === "devices"}
  <SettingsSection id="devices" title="Other devices">
    <DeviceLinkSettings links={data.deviceLinks ?? []} created={form?.deviceLink ?? null} />
  </SettingsSection>
  {/if}
  {#if data.password.enabled}
    {#if current === "password"}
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
  {/if}
  {#if current === "storage"}
  <SettingsSection id="storage" title="Storage">
    <StorageUsage usage={data.usage} />
    <p class="status-link"><a href="/settings/status">Background job status</a></p>
  </SettingsSection>
  {/if}
  {#if current === "activity"}
  <SettingsSection id="activity" title="Sign-in activity">
    <SignInActivity activity={data.activity} />
  </SettingsSection>
  {/if}
</div>

<style>
  h1 {
    margin: 0 0 var(--space-2);
    font-size: var(--font-size-large);
  }

  nav {
    position: sticky;
    top: 0;
    z-index: 5;
    margin: 0 0 var(--space-2);
    overflow-x: auto;
    background: var(--color-page);
    border-bottom: 1px solid var(--color-border);
    scrollbar-width: none;
  }

  nav.more {
    mask-image: linear-gradient(to right, black calc(100% - 28px), transparent);
  }

  [role="tablist"] {
    display: flex;
    gap: var(--space-1);
    width: max-content;
  }

  [role="tab"] {
    display: inline-flex;
    flex: none;
    align-items: center;
    min-height: 28px;
    padding: 0 var(--space-3);
    border: 1px solid transparent;
    border-bottom: 0;
    border-radius: var(--radius) var(--radius) 0 0;
    background: none;
    box-shadow: none;
    color: var(--color-text);
    font-weight: normal;
    white-space: nowrap;
  }

  [role="tab"]:hover {
    color: var(--color-accent);
    background: var(--color-surface);
  }

  [role="tab"][aria-selected="true"] {
    border-color: var(--color-border);
    background: var(--gradient-bar);
    box-shadow: inset 0 2px 0 var(--color-accent);
    font-weight: bold;
  }

  [role="tab"]:focus-visible {
    outline: var(--focus-ring);
    outline-offset: -2px;
  }

  @media (pointer: coarse) {
    [role="tab"] {
      min-height: var(--touch-target);
    }
  }

  .status-link {
    margin: var(--space-3) 0 0;
  }

  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
