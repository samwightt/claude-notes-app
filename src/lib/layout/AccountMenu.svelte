<script lang="ts">
  import { tick } from "svelte";
  import { arrowAndVim, registry } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import type { AccountEntry } from "#lib/layout/account-entries.js";
  import { signOutAndLeave, type SignOutDeps } from "#lib/sign-out.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";


  type Props = {
    name: string;
    entries: AccountEntry[];
    signOut: SignOutDeps["signOut"];
    navigate: SignOutDeps["navigate"];
  };

  let { name, entries, signOut, navigate }: Props = $props();

  let open = $state(false);
  let root = $state<HTMLElement>();
  let trigger = $state<HTMLButtonElement>();
  let menu = $state<HTMLElement>();

  const items = () =>
    [...(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].filter((item) =>
      item.checkVisibility?.() ?? true,
    );

  async function show() {
    open = true;
    await tick();
    items()[0]?.focus();
  }

  function hide(restoreFocus = true) {
    open = false;
    if (restoreFocus) trigger?.focus();
  }

  function move(step: number) {
    const all = items();
    if (all.length === 0) return;
    const current = all.indexOf(document.activeElement as HTMLElement);
    all[(current + step + all.length) % all.length].focus();
  }

  async function doSignOut() {
    hide();
    const result = await signOutAndLeave({ signOut, navigate });
    if (!result.ok) toasts.error(result.message);
  }

  function showShortcuts() {
    hide();
    registry.dispatch("?");
  }

  function onMenuKeydown(event: KeyboardEvent) {
    if (event.key === "Tab") hide();
  }

  function onOutsidePointer(event: PointerEvent) {
    if (open && root && !root.contains(event.target as Node)) hide(false);
  }

  useActions(() => [
    {
      id: "account.menu",
      label: "Open account menu",
      keys: ["m"],
      run: () => (open ? hide() : show()),
      enabled: () => entries.length > 0,
      modal: () => open,
    },
    {
      id: "account.sign-out",
      label: "Sign out",
      keys: [],
      run: doSignOut,
      enabled: () => entries.includes("sign-out"),
    },
    {
      id: "account.menu.next",
      label: "Next account menu entry",
      keys: arrowAndVim.down,
      run: () => move(1),
      enabled: () => open,
      modal: () => open,
      layer: "dialog",
    },
    {
      id: "account.menu.previous",
      label: "Previous account menu entry",
      keys: arrowAndVim.up,
      run: () => move(-1),
      enabled: () => open,
      modal: () => open,
      layer: "dialog",
    },
    {
      id: "account.menu.close",
      label: "Close account menu",
      keys: ["Escape"],
      run: () => hide(),
      enabled: () => open,
      modal: () => open,
      layer: "dialog",
    },
  ]);
</script>

<svelte:window onpointerdown={onOutsidePointer} />

<div class="account" bind:this={root}>
  <button
    bind:this={trigger}
    class="trigger"
    type="button"
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label="Account menu for {name}"
    onclick={() => (open ? hide() : show())}
  >
    <span class="name">{name}</span>
    <span class="caret" aria-hidden="true">▾</span>
  </button>
  {#if open}
    <div class="menu" role="menu" aria-label="Account" tabindex="-1" bind:this={menu} onkeydown={onMenuKeydown}>
      {#if entries.includes("settings")}
        <a role="menuitem" href="/settings" onclick={() => hide(false)}>Settings</a>
      {/if}
      {#if entries.includes("invites")}
        <a role="menuitem" href="/invites" onclick={() => hide(false)}>Invite</a>
      {/if}
      {#if entries.includes("shortcuts")}
        <button role="menuitem" type="button" class="shortcuts" onclick={showShortcuts}>
          Keyboard shortcuts
        </button>
      {/if}
      {#if entries.includes("sign-out")}
        <button role="menuitem" type="button" class="sign-out" onclick={doSignOut}>Sign out</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .account {
    position: relative;
  }

  .trigger {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    max-width: 40vw;
    padding: var(--space-1) var(--space-2);
    background: none;
    border: 1px solid transparent;
    border-radius: var(--radius);
    box-shadow: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    cursor: pointer;
  }

  .trigger:hover,
  .trigger[aria-expanded="true"] {
    color: var(--color-accent);
    border-color: var(--color-control-border);
  }

  .trigger:focus-visible,
  [role="menuitem"]:focus-visible {
    outline: var(--focus-ring);
    outline-offset: -2px;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .caret {
    font-size: var(--font-size-small);
  }

  .menu {
    position: absolute;
    top: 100%;
    right: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    min-width: 12em;
    max-width: calc(100vw - 2 * var(--space-2));
    margin-top: var(--space-1);
    padding: var(--space-1) 0;
    background: var(--color-surface-raised);
    border: 1px solid var(--color-control-border);
    border-radius: var(--radius);
    box-shadow: var(--shadow-popover);
    font-size: var(--font-size);
    font-weight: normal;
    letter-spacing: normal;
  }

  [role="menuitem"] {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    padding: var(--space-2) var(--space-3);
    background: none;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    color: var(--color-text);
    font: inherit;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }

  [role="menuitem"]:hover,
  [role="menuitem"]:focus {
    background: var(--color-surface);
    color: var(--color-accent);
    box-shadow: inset 2px 0 0 var(--color-accent);
  }

  @media (pointer: coarse) {
    .shortcuts {
      display: none;
    }
  }

  .sign-out {
    border-top: 1px solid var(--color-border-light);
  }
</style>
