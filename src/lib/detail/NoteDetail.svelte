<script lang="ts">
  import { formatDate } from "#lib/format-date.js";
  import { goto, invalidateAll } from "$app/navigation";
  import { onDestroy, tick, untrack } from "svelte";
  import { arrowAndVim } from "#lib/actions/registry.js";
  import DetailHeader from "./DetailHeader.svelte";
  import TagEditor from "./TagEditor.svelte";
  import type { TagData } from "./types.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { pageHref } from "#lib/grid/pagination.js";
  import { createAutosave } from "#lib/notes/autosave.svelte.js";
  import { putNoteBody } from "#lib/notes/client.js";
  import { noteName, noteRest } from "#lib/notes/excerpt.js";
  import { NOTE_MAX_LENGTH } from "#lib/notes/limits.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";
  import { setTrashed } from "#lib/trash/client.js";

  type DetailNote = { id: string; name: string; body: string; createdAt: Date };
  let {
    note,
    boardPage,
    position,
    newerId,
    olderId,
    tags,
    knownTags,
    addTagForm,
  }: TagData & {
    note: DetailNote;
    boardPage: number;
    position?: { current: number; total: number };
    newerId: string | null;
    olderId: string | null;
  } = $props();

  const boardHref = $derived(pageHref(boardPage));

  // svelte-ignore state_referenced_locally
  const autosave = createAutosave({
    initial: note.body,
    save: (body) => putNoteBody(untrack(() => note.id), body),
  });
  let editing = $state(false);
  // svelte-ignore state_referenced_locally
  let text = $state(note.body);
  const shown = $derived(note.name === noteName(note.body) ? noteRest(text) : text);
  let field = $state<HTMLTextAreaElement>();
  let reader = $state<HTMLButtonElement>();
  let editor = $state<HTMLElement>();

  const statusLabels = {
    idle: "",
    saving: "Saving…",
    saved: "Saved",
    error: "Not saved",
    empty: "A note can't be empty",
  } as const;

  async function startEditing() {
    if (editing) return;
    editing = true;
    await tick();
    field?.focus();
    field?.setSelectionRange(text.length, text.length);
  }

  async function finishEditing() {
    if (!editing) return;
    const result = await autosave.flush();
    if (result === "error") {
      toasts.error("Could not save the note. Your edit is still here, so try again.");
      field?.focus();
      return;
    }
    if (result === "empty") text = autosave.revert();
    else text = text.trim();
    editing = false;
    await tick();
    reader?.focus();
    if (result === "saved" && text !== note.body) await invalidateAll();
  }

  function edit(event: Event & { currentTarget: HTMLTextAreaElement }) {
    text = event.currentTarget.value;
    autosave.change(text);
  }

  function outsideEditor(event: PointerEvent) {
    if (editing && editor && !editor.contains(event.target as Node)) void finishEditing();
  }

  function leaving(event: BeforeUnloadEvent) {
    if (autosave.dirty) event.preventDefault();
  }

  function hidden() {
    if (document.visibilityState === "hidden" && autosave.dirty) void autosave.flush();
  }

  onDestroy(() => {
    if (autosave.dirty) void autosave.flush();
  });

  async function moveToTrash() {
    if (editing && (await autosave.flush()) === "error") {
      toasts.error("Could not save the note, so it was not moved to the trash.");
      return;
    }
    if (await setTrashed(note.id, true)) await goto(boardHref);
  }

  useActions(() => [
    {
      id: "note.edit",
      label: "Edit note",
      keys: ["Enter"],
      run: () => void startEditing(),
      enabled: () => !editing,
    },
    {
      id: "note.finish-edit",
      label: "Finish editing",
      keys: ["Escape"],
      run: () => void finishEditing(),
      enabled: () => editing,
      allowInInputs: true,
      layer: "form",
    },
    {
      id: "note.trash",
      label: "Move note to trash",
      keys: ["Delete"],
      run: () => void moveToTrash(),
    },
    {
      id: "detail.newer",
      label: "Newer note",
      keys: arrowAndVim.left,
      run: () => void goto(`/items/${newerId}`),
      enabled: () => !editing && newerId !== null,
    },
    {
      id: "detail.older",
      label: "Older note",
      keys: arrowAndVim.right,
      run: () => void goto(`/items/${olderId}`),
      enabled: () => !editing && olderId !== null,
    },
    {
      id: "detail.back",
      label: "Back to the board",
      keys: ["Escape"],
      run: () => void goto(boardHref),
      enabled: () => !editing,
    },
  ]);
</script>

<svelte:head><title>{note.name}</title></svelte:head>
<svelte:window onpointerdown={outsideEditor} onbeforeunload={leaving} />
<svelte:document onvisibilitychange={hidden} />

<section class="panel" data-wide>
  <DetailHeader
    name={note.name}
    noun="note"
    {newerId}
    {olderId}
    {boardHref}
    {position}
    ontrash={moveToTrash}
  />
  <article bind:this={editor}>
    <div class="meta">
      <time datetime={new Date(note.createdAt).toISOString()}>
        {formatDate("long", note.createdAt)}
      </time>
      {#if editing}
        <span class="status" role="status" data-state={autosave.status}>
          {statusLabels[autosave.status]}
          {#if autosave.status === "error"}
            <button type="button" class="link" onclick={() => void autosave.flush()}>Retry</button>
          {/if}
        </span>
      {/if}
    </div>
    {#if editing}
      <textarea
          bind:this={field}
          value={text}
          oninput={edit}
          aria-label="Note text"
          maxlength={NOTE_MAX_LENGTH}
          rows="12"
        ></textarea>
    {:else}
      <button
        bind:this={reader}
        type="button"
        class="text"
        aria-label="Edit note"
        onclick={startEditing}
      >
        {#if shown}{shown}{:else}<span class="placeholder">Click or press Enter to write more</span>{/if}
      </button>
    {/if}
  </article>
  <div class="tags">
    <TagEditor {tags} {knownTags} form={addTagForm} />
  </div>
</section>

<style>
  .panel {
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  article {
    max-width: 72ch;
    min-height: 40vh;
    padding: var(--space-3);
  }

  .tags {
    max-width: 72ch;
    padding: 0 var(--space-3) var(--space-3);
  }

  time {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    text-transform: uppercase;
  }

  .meta {
    display: flex;
    gap: var(--space-2);
    align-items: center;
    justify-content: space-between;
    min-height: 1.5em;
  }

  .status {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    text-transform: uppercase;
  }

  .status[data-state="error"],
  .status[data-state="empty"] {
    color: var(--color-error);
  }

  .status .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-accent);
    font: inherit;
    font-weight: normal;
    text-transform: inherit;
    text-decoration: underline;
  }

  .text,
  textarea {
    box-sizing: border-box;
    width: 100%;
    margin: var(--space-2) 0 0;
    font-size: var(--font-size);
    line-height: 1.5;
  }

  .text {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    justify-content: flex-start;
    min-height: 12em;
    padding: var(--space-1);
    border: 1px solid var(--color-control-border);
    border-radius: var(--radius);
    background: var(--color-field);
    box-shadow: var(--shadow-inset);
    color: var(--color-text);
    font-weight: normal;
    text-align: left;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    cursor: text;
  }

  .text:hover:not(:disabled) {
    border-color: var(--color-accent);
    filter: none;
  }

  .text:active:not(:disabled) {
    filter: none;
    box-shadow: var(--shadow-inset);
  }

  textarea {
    display: block;
    padding: var(--space-1);
    resize: vertical;
    min-height: 12em;
  }

  .placeholder {
    color: var(--color-text-muted);
  }
</style>
