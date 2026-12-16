<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { usePasteHandlers } from "#lib/actions/use-actions.svelte.js";
  import { classifyPaste } from "#lib/capture/classify.js";
  import InlinePanel from "#lib/capture/InlinePanel.svelte";
  import PanelOpener from "#lib/capture/PanelOpener.svelte";
  import { useCapturePanel } from "#lib/capture/use-capture-panel.svelte.js";
  import { reportSave } from "#lib/http/save-result.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";
  import { createNote } from "./client.js";
  import { NOTE_MAX_LENGTH } from "./limits.js";

  let body = $state("");
  let saving = $state(false);
  let pasted = $state(false);

  const panel = useCapturePanel({
    id: "note",
    open: { id: "note.new", label: "New note", keys: ["n"] },
    cancel: { id: "note.cancel", label: "Cancel the new note", keys: ["Escape"], layer: "form" },
    isDirty: () => body.trim() !== "",
    onclose: () => {
      body = "";
      pasted = false;
    },
  });

  usePasteHandlers(() => [
    {
      id: "note.paste",
      description: "Paste text to add a note",
      run: (data) => {
        const captured = classifyPaste(data);
        if (captured?.kind !== "text" || !panel.acceptsPaste) return false;
        body = captured.text;
        pasted = true;
        void panel.show();
        return true;
      },
    },
  ]);

  function submitOnEnter(event: KeyboardEvent) {
    if (event.key !== "Enter" || event.isComposing || event.keyCode === 229) return;
    const modified = event.metaKey || event.ctrlKey;
    if (!modified && (!pasted || event.shiftKey)) return;
    event.preventDefault();
    (event.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    saving = true;
    try {
      if (!reportSave(await createNote(body), toasts)) return;
      await panel.close();
      await invalidateAll();
    } finally {
      saving = false;
    }
  }
</script>

<PanelOpener {panel} label="New note" />
{#if panel.open}
  <InlinePanel
    ariaLabel="New note"
    label="Note"
    saveLabel="Save note"
    busy={saving}
    canSave={body.trim() !== ""}
    onsubmit={save}
    oncancel={() => void panel.close()}
  >
    <textarea
      {@attach panel.field}
      bind:value={body}
      rows="5"
      maxlength={NOTE_MAX_LENGTH}
      placeholder="Write something to keep"
      onkeydown={submitOnEnter}
      oninput={() => (pasted = false)}
    ></textarea>
  </InlinePanel>
{/if}

<style>
  textarea {
    resize: vertical;
    min-height: 6em;
  }
</style>
