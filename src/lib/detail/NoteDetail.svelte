<script lang="ts">
  import { goto } from "$app/navigation";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { pageHref } from "#lib/grid/pagination.js";
  import { setTrashed } from "#lib/trash/client.js";

  type DetailNote = { id: string; name: string; body: string; createdAt: Date };
  let { note, boardPage }: { note: DetailNote; boardPage: number } = $props();

  const boardHref = $derived(pageHref(boardPage));
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeStyle: "short" });

  async function moveToTrash() {
    if (await setTrashed(note.id, true)) await goto(boardHref);
  }

  useActions(() => [
    {
      id: "note.trash",
      label: "Move note to trash",
      keys: ["Delete"],
      run: () => void moveToTrash(),
    },
    {
      id: "note.back",
      label: "Back to the board",
      keys: ["Escape"],
      run: () => void goto(boardHref),
    },
  ]);
</script>

<svelte:head><title>{note.name}</title></svelte:head>

<section class="panel">
  <header>
    <h2>{note.name}</h2>
    <nav aria-label="Note navigation">
      <a href={boardHref}>Board</a>
      <button type="button" onclick={moveToTrash}>Move to trash</button>
    </nav>
  </header>
  <article>
    <time datetime={new Date(note.createdAt).toISOString()}>
      {dateFormat.format(new Date(note.createdAt))}
    </time>
    <p class="text">{note.body}</p>
  </article>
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
    gap: var(--space-3);
  }

  nav button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-accent);
    font: inherit;
    font-weight: normal;
    cursor: pointer;
  }

  nav button:hover {
    text-decoration: underline;
  }

  article {
    max-width: 72ch;
    padding: var(--space-3);
  }

  time {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    text-transform: uppercase;
  }

  .text {
    margin: var(--space-2) 0 0;
    font-size: var(--font-size-large);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  @media (max-width: 640px) {
    nav a,
    nav button {
      display: inline-flex;
      align-items: center;
      min-height: var(--touch-target);
    }
  }
</style>
