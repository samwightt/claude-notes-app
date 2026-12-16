<script lang="ts">
  import { enhance } from "$app/forms";
  import { renderSVG } from "uqr";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { formatDate } from "#lib/format-date.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";

  type Created = { url: string; expiresAt: string };
  type Link = { id: string; createdAt: string; expiresAt: string };
  let { links, created = null }: { links: Link[]; created?: Created | null } = $props();

  let createForm = $state<HTMLFormElement>();
  const qr = $derived(created ? renderSVG(created.url, { border: 2 }) : "");
  const time = (iso: string) => formatDate("time", iso, { locale: "en", timeZone: "UTC" });

  async function copy() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.url);
      toasts.success("Link copied");
    } catch {
      toasts.error("Could not copy the link");
    }
  }

  useActions(() => [
    {
      id: "settings.device-link.create",
      label: "Create a sign-in link for another device",
      keys: ["d"],
      run: () => createForm?.requestSubmit(),
    },
  ]);
</script>

<p class="intro">
  Sign in on a phone or another computer that has no passkey yet. The link works once, for ten
  minutes, then asks you to add a passkey on that device.
</p>

<form method="POST" action="?/createDeviceLink" use:enhance bind:this={createForm}>
  <button type="submit" class="secondary">Create sign-in link</button>
</form>

{#if created}
  <div class="created" role="status">
    <div class="qr" aria-label="QR code to scan with your other device" role="img">
      <!-- eslint-disable-next-line svelte/no-at-html-tags -- generated locally from our own URL -->
      {@html qr}
    </div>
    <div class="share">
      <label>
        Sign-in link
        <input readonly value={created.url} onfocus={(event) => event.currentTarget.select()} />
      </label>
      <div class="row">
        <button type="button" onclick={copy}>Copy link</button>
        <span class="note">Expires at {time(created.expiresAt)} UTC. Works once.</span>
      </div>
    </div>
  </div>
{/if}

{#if links.length > 0}
  <h3>Outstanding links</h3>
  <ul>
    {#each links as link (link.id)}
      <li>
        <span>Created {time(link.createdAt)} UTC, expires {time(link.expiresAt)} UTC</span>
        <form method="POST" action="?/revokeDeviceLink" use:enhance>
          <input type="hidden" name="id" value={link.id} />
          <button class="secondary" type="submit">Revoke link created {time(link.createdAt)}</button>
        </form>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .intro,
  .note {
    color: var(--color-text-muted);
  }

  .intro {
    margin: 0 0 var(--space-2);
  }

  .created {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    margin-top: var(--space-3);
  }

  .qr {
    width: 168px;
    height: 168px;
    padding: var(--space-1);
    background: var(--color-qr-background);
    border: 1px solid var(--color-control-border);
    border-radius: var(--radius);
  }

  .qr :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .share {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 220px;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 2px;
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
  }

  input {
    width: 100%;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  h3 {
    margin: var(--space-3) 0 var(--space-1);
    font-size: var(--font-size);
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-1) 0;
  }
</style>
