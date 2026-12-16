<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { tick } from "svelte";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import InlinePanel from "#lib/capture/InlinePanel.svelte";
  import { openPanel } from "#lib/capture/open-panel.svelte.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";
  import { saveNoteRequest } from "./client.js";
  import { NOTE_MAX_LENGTH } from "./excerpt.js";

  const open = $derived(openPanel.current === "note");
  let body = $state("");
  let saving = $state(false);
  let field = $state<HTMLTextAreaElement>();
  let opener = $state<HTMLButtonElement>();

  async function show() {
    openPanel.current = "note";
    await tick();
    field?.focus();
  }

  async function close() {
    openPanel.current = null;
    body = "";
    await tick();
    opener?.focus();
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    saving = true;
    try {
      const result = await saveNoteRequest(body);
      if (!result.ok) {
        toasts.error(result.error);
        return;
      }
      toasts.success("Note saved");
      await close();
      await invalidateAll();
    } finally {
      saving = false;
    }
  }

  useActions(() => [
    {
      id: "note.new",
      label: "New note",
      keys: ["n"],
      run: () => void show(),
      enabled: () => !open,
    },
    {
      id: "note.cancel",
      label: "Cancel the new note",
      keys: ["Escape"],
      layer: "form",
      run: () => void close(),
      enabled: () => open,
      allowInInputs: true,
    },
  ]);
</script>

<button
  bind:this={opener}
  type="button"
  class="secondary"
  aria-expanded={open}
  onclick={show}
>
  New note
</button>
{#if open}
  <InlinePanel
    ariaLabel="New note"
    label="Note"
    saveLabel="Save note"
    busy={saving}
    canSave={body.trim() !== ""}
    onsubmit={save}
    oncancel={close}
  >
    <textarea
      bind:this={field}
      bind:value={body}
      rows="5"
      maxlength={NOTE_MAX_LENGTH}
      placeholder="Write something to keep"
    ></textarea>
  </InlinePanel>
{/if}

<style>
  textarea {
    resize: vertical;
    min-height: 6em;
  }

  @media (max-width: 640px), (pointer: coarse) {
    button {
      min-height: var(--touch-target);
    }
  }
</style>
