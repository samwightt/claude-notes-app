<script lang="ts">
  import { goto } from "$app/navigation";
  import { useActions } from "#lib/actions/use-actions.svelte.js";

  type Props = {
    signedIn: boolean;
    navigate?: (path: string) => unknown;
  };

  let { signedIn, navigate = (path) => goto(path) }: Props = $props();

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
    <nav aria-label="Main">
      <a href="/trash">Trash</a>
      <a href="/invites">Invite</a>
      <a href="/settings">Settings</a>
    </nav>
  {/if}
</header>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    box-shadow: 0 1px 0 var(--color-border-light) inset;
    padding: 0 var(--space-3);
    font-size: 12px;
    font-weight: bold;
    letter-spacing: 0.04em;
  }

  a {
    display: inline-flex;
    align-items: center;
    min-height: var(--space-4);
    padding: 0 var(--space-2);
    color: inherit;
    text-decoration: none;
  }

  @media (max-width: 640px), (pointer: coarse) {
    a {
      min-height: var(--touch-target);
    }
  }

  a:hover {
    color: var(--color-accent);
  }

  a:focus-visible {
    outline: 1px solid var(--color-accent);
    outline-offset: -2px;
  }

  .brand {
    padding-left: 0;
  }
</style>
