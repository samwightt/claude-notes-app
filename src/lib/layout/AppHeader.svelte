<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { goto } from "$app/navigation";
  import NotificationBell from "#lib/toast/NotificationBell.svelte";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { authClient } from "#lib/auth-client.js";
  import SearchBox from "#lib/search/SearchBox.svelte";
  import AccountMenu from "./AccountMenu.svelte";

  type Props = {
    signedIn: boolean;
    query?: string;
    account?: { name: string; entries: ComponentProps<typeof AccountMenu>["entries"] } | null;
    navigate?: (path: string, options?: { invalidateAll: boolean }) => unknown;
    signOut?: () => ReturnType<typeof authClient.signOut>;
  };

  let {
    signedIn,
    query = "",
    account = null,
    navigate = (path, options) => goto(path, options),
    signOut = () => authClient.signOut(),
  }: Props = $props();

  useActions(() => [
    {
      id: "nav.settings",
      label: "Go to settings",
      keys: [","],
      run: () => navigate("/settings"),
      enabled: () => signedIn,
    },
    {
      id: "nav.trash",
      label: "Go to trash",
      keys: ["T"],
      run: () => navigate("/trash"),
      enabled: () => signedIn,
    },
    {
      id: "nav.on-this-day",
      label: "Go to On this day",
      keys: ["y"],
      run: () => navigate("/on-this-day"),
      enabled: () => signedIn,
    },
    {
      id: "nav.invites",
      label: "Invite a user",
      keys: ["i"],
      run: () => navigate("/invites"),
      enabled: () => signedIn,
    },
  ]);
</script>

<header>
  <a class="brand" href="/">Magpie</a>
  {#if signedIn}
    <SearchBox {query} navigate={(href) => navigate(href)} />
    <nav aria-label="Main">
      <a href="/on-this-day">On this day</a>
      <a href="/trash">Trash</a>
      <NotificationBell />
    </nav>
    {#if account}
      <AccountMenu name={account.name} entries={account.entries} {signOut} {navigate} />
    {/if}
  {/if}
</header>

<style>
  header {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    box-shadow: 0 1px 0 var(--color-border-light) inset;
    padding: 0 var(--space-3);
    font-size: var(--font-size-title);
    font-weight: bold;
    letter-spacing: 0.04em;
  }

  nav {
    display: flex;
    align-items: center;
  }

  a {
    display: inline-flex;
    align-items: center;
    padding: 0 var(--space-2);
    color: inherit;
    text-decoration: none;
    transition: color var(--duration-fast) var(--ease);
  }

  a:hover {
    color: var(--color-accent);
  }

  a:focus-visible {
    outline: 1px solid var(--color-accent);
    outline-offset: -2px;
  }

  nav {
    display: flex;
    margin-left: auto;
  }

  .brand {
    padding-left: 0;
  }
</style>
