<script lang="ts">
  import { goto, invalidateAll } from "$app/navigation";
  import { onDestroy, untrack } from "svelte";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { pageHref } from "#lib/grid/pagination.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";
  import { setTrashed } from "#lib/trash/client.js";
  import {
    requestLinkRefetch,
    saveLinkText,
    type LinkDetailData,
  } from "./detail.js";
  import { LINK_DESCRIPTION_MAX, LINK_TITLE_MAX } from "./text.js";

  const POLL_INTERVAL = 2000;
  const MAX_POLLS = 60;

  let { data }: { data: LinkDetailData } = $props();

  const link = $derived(data.link);
  const name = $derived(link.title ?? link.host);
  const boardHref = $derived(pageHref(data.boardPage));
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeStyle: "short" });
  const when = (date: Date) => dateFormat.format(new Date(date));

  // svelte-ignore state_referenced_locally
  let title = $state(link.title ?? "");
  // svelte-ignore state_referenced_locally
  let description = $state(link.description ?? "");
  let saving = $state(false);
  let refetching = $state(false);
  let imageFailed = $state(false);
  let faviconFailed = $state(false);

  const dirty = $derived(title !== (link.title ?? "") || description !== (link.description ?? ""));
  const pending = $derived(link.status === "pending");
  const showImage = $derived(link.hasImage && !imageFailed);
  const showFavicon = $derived(link.hasFavicon && !faviconFailed);

  let touched = $state(false);

  $effect(() => {
    void link.title;
    void link.description;
    untrack(() => {
      if (touched) return;
      title = link.title ?? "";
      description = link.description ?? "";
    });
  });

  $effect(() => {
    if (!pending) return;
    let polls = 0;
    const timer = setInterval(() => {
      if (++polls > MAX_POLLS) clearInterval(timer);
      else void invalidateAll();
    }, POLL_INTERVAL);
    return () => clearInterval(timer);
  });

  async function save(event?: Event) {
    event?.preventDefault();
    if (!dirty || saving) return;
    saving = true;
    const ok = await saveLinkText(link.id, { title, description });
    saving = false;
    if (!ok) {
      toasts.error("Could not save your changes. They are still here, so try again.");
      return;
    }
    toasts.success("Saved");
    touched = false;
    await invalidateAll();
  }

  async function refetch() {
    if (refetching || pending) return;
    refetching = true;
    const ok = await requestLinkRefetch(link.id);
    refetching = false;
    if (!ok) {
      toasts.error("Could not refetch the page");
      return;
    }
    await invalidateAll();
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(link.url);
      toasts.success("Copied the address");
    } catch {
      toasts.error("Could not copy the address");
    }
  }

  function openLink() {
    window.open(link.url, "_blank", "noopener,noreferrer");
  }

  async function moveToTrash() {
    if (await setTrashed(link.id, true)) await goto(boardHref);
  }

  onDestroy(() => {
    if (dirty) toasts.error("Your unsaved edits to the link were discarded.");
  });

  useActions(() => [
    { id: "link.open", label: "Open link in a new tab", keys: ["o"], run: openLink },
    { id: "link.copy", label: "Copy link address", keys: ["c"], run: () => void copyUrl() },
    {
      id: "link.refetch",
      label: "Refetch link details",
      keys: ["f"],
      run: () => void refetch(),
      enabled: () => !pending,
    },
    {
      id: "link.trash",
      label: "Move link to trash",
      keys: ["Delete"],
      run: () => void moveToTrash(),
    },
    {
      id: "link.newer",
      label: "Newer item",
      keys: arrowAndVim.left,
      run: () => void goto(`/items/${data.newerId}`),
      enabled: () => data.newerId !== null,
    },
    {
      id: "link.older",
      label: "Older item",
      keys: arrowAndVim.right,
      run: () => void goto(`/items/${data.olderId}`),
      enabled: () => data.olderId !== null,
    },
    {
      id: "link.back",
      label: "Back to the board",
      keys: ["Escape"],
      run: () => void goto(boardHref),
    },
  ]);
</script>

<svelte:head><title>{name}</title></svelte:head>

<section class="panel">
  <header>
    <h2>{name}</h2>
    <nav aria-label="Item navigation">
      {#if data.newerId}
        <a class="button secondary" href={`/items/${data.newerId}`} title="Newer item (← or h)"
          >← Newer</a
        >
      {:else}
        <button type="button" class="secondary" disabled title="This is the newest item"
          >← Newer</button
        >
      {/if}
      <a class="button secondary" href={boardHref} title="Back to the board (Esc)">Board</a>
      {#if data.olderId}
        <a class="button secondary" href={`/items/${data.olderId}`} title="Older item (→ or l)"
          >Older →</a
        >
      {:else}
        <button type="button" class="secondary" disabled title="This is the oldest item"
          >Older →</button
        >
      {/if}
    </nav>
    <button type="button" class="danger" onclick={moveToTrash}>Move to trash</button>
  </header>
  <div class="body">
    <div class="stage" class:pending>
      {#if showImage}
        <img
          src={`/items/${link.id}/preview`}
          alt={`Preview of ${name}`}
          onerror={() => (imageFailed = true)}
        />
      {:else if showFavicon}
        <img
          class="large-favicon"
          src={`/items/${link.id}/favicon`}
          alt=""
          onerror={() => (faviconFailed = true)}
        />
      {:else}
        <span class="initial" aria-hidden="true">{link.host.charAt(0).toUpperCase()}</span>
      {/if}
    </div>
    <aside aria-label="Link details">
      {#if pending}
        <p class="notice" role="status">Fetching the page…</p>
      {:else if link.status === "failed"}
        <div class="notice error" role="alert">
          <strong>Could not fetch this page.</strong>
          {#if link.fetchError}<span>{link.fetchError}</span>{/if}
          <button type="button" onclick={refetch} disabled={refetching}>Refetch</button>
        </div>
      {/if}
      <form onsubmit={save}>
        <label>
          Title
          <input bind:value={title} oninput={() => (touched = true)} maxlength={LINK_TITLE_MAX} placeholder={link.host} />
        </label>
        <label>
          Description
          <textarea bind:value={description} oninput={() => (touched = true)} maxlength={LINK_DESCRIPTION_MAX} rows="5"></textarea>
        </label>
        <button type="submit" disabled={!dirty || saving} aria-busy={saving}>Save changes</button>
      </form>
      <dl>
        <dt>Address</dt>
        <dd class="url">
          <a href={link.url} target="_blank" rel="noopener noreferrer">{link.url}</a>
        </dd>
        <dt>Site</dt>
        <dd class="site">
          {#if showFavicon}
            <img src={`/items/${link.id}/favicon`} alt="" width="16" height="16" />
          {/if}
          {link.siteName ?? link.host}
        </dd>
        <dt>Saved</dt>
        <dd><time datetime={new Date(link.createdAt).toISOString()}>{when(link.createdAt)}</time></dd>
        {#if link.fetchedAt}
          <dt>Last fetched</dt>
          <dd>
            <time datetime={new Date(link.fetchedAt).toISOString()}>{when(link.fetchedAt)}</time>
          </dd>
        {/if}
      </dl>
      <div class="actions">
        <a class="button" href={link.url} target="_blank" rel="noopener noreferrer"
          >Open link ↗</a
        >
        <button type="button" class="secondary" onclick={copyUrl}>Copy URL</button>
        {#if link.status !== "failed"}
          <button
            type="button"
            class="secondary"
            onclick={refetch}
            disabled={pending || refetching}
            aria-busy={pending || refetching}>Refetch</button
          >
        {/if}
      </div>
    </aside>
  </div>
</section>

<style>
  .panel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  header {
    display: flex;
    gap: var(--space-2);
    align-items: center;
    justify-content: space-between;
    margin: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--gradient-bar);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
  }

  h2 {
    margin: 0;
    font-size: var(--font-size);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  nav {
    display: flex;
    flex: none;
    gap: var(--space-1);
  }

  nav > * {
    min-width: 4.5em;
  }

  @media (pointer: coarse) {
    nav > * {
      min-width: var(--touch-target);
    }
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 300px;
  }

  .stage {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 200px;
    padding: var(--space-2);
    background: var(--color-page);
    box-shadow: var(--shadow-inset);
    color: var(--color-text-muted);
  }

  .stage img:not(.large-favicon) {
    display: block;
    max-width: 100%;
    max-height: calc(100vh - 120px);
    object-fit: contain;
  }

  .large-favicon {
    width: 64px;
    height: 64px;
    object-fit: contain;
  }

  .initial {
    font-size: var(--font-size-large);
    font-weight: bold;
  }

  .pending::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(
      90deg,
      transparent,
      color-mix(in srgb, var(--color-text) 10%, transparent),
      transparent
    );
    background-size: 200% 100%;
    animation: sweep 1.4s linear infinite;
  }

  @keyframes sweep {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .pending::after {
      animation: none;
    }
  }

  aside {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-2);
    border-left: 1px solid var(--color-border);
  }

  .notice {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
    margin: 0;
    color: var(--color-text-muted);
  }

  .notice.error {
    color: var(--color-error);
  }

  form {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    align-items: flex-start;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 2px;
    align-self: stretch;
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    text-transform: uppercase;
  }

  label :global(input),
  label :global(textarea) {
    text-transform: none;
    font-size: var(--font-size);
    color: var(--color-text);
  }

  dl {
    margin: 0;
  }

  dt {
    margin-top: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    text-transform: uppercase;
  }

  dt:first-child {
    margin-top: 0;
  }

  dd {
    margin: 0;
  }

  .url {
    overflow-wrap: anywhere;
  }

  .site {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  @media (max-width: 640px) {
    header {
      flex-wrap: wrap;
    }

    h2 {
      flex: 1 1 100%;
    }

    nav {
      flex: 1;
    }

    nav > * {
      flex: 1;
    }

    .body {
      grid-template-columns: minmax(0, 1fr);
    }

    aside {
      border-left: 0;
      border-top: 1px solid var(--color-border);
    }

    .stage img:not(.large-favicon) {
      max-height: 50vh;
    }
  }
</style>
