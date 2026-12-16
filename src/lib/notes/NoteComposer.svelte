<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { tick } from "svelte";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";
  import { NOTE_MAX_LENGTH } from "./excerpt.js";

  let open = $state(false);
  let body = $state("");
  let saving = $state(false);
  let field = $state<HTMLTextAreaElement>();
  let opener = $state<HTMLButtonElement>();

  async function show() {
    open = true;
    await tick();
    field?.focus();
  }

  async function close() {
    open = false;
    body = "";
    await tick();
    opener?.focus();
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    saving = true;
    try {
      const response = await fetch("/api/notes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!response.ok) {
        toasts.error("Could not save the note");
        return;
      }
      toasts.success("Note saved");
      await close();
      await invalidateAll();
    } catch {
      toasts.error("Could not save the note");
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
      run: () => void close(),
      enabled: () => open,
      allowInInputs: true,
    },
  ]);
</script>

{#if open}
  <form onsubmit={save} aria-label="New note">
    <label>
      <span>Note</span>
      <textarea
        bind:this={field}
        bind:value={body}
        rows="5"
        maxlength={NOTE_MAX_LENGTH}
        placeholder="Write something to keep"
      ></textarea>
    </label>
    <div class="buttons">
      <button type="submit" aria-busy={saving} disabled={body.trim() === ""}>Save note</button>
      <button type="button" class="secondary" onclick={close}>Cancel</button>
    </div>
  </form>
{:else}
  <button bind:this={opener} type="button" class="secondary" onclick={show}>New note</button>
{/if}

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  label {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  span {
    color: var(--color-text-muted);
    font-size: var(--font-size-small);
    text-transform: uppercase;
  }

  textarea {
    resize: vertical;
    min-height: 6em;
  }

  .buttons {
    display: flex;
    gap: var(--space-2);
  }

  @media (max-width: 640px), (pointer: coarse) {
    button {
      min-height: var(--touch-target);
    }

    textarea {
      font-size: var(--font-size-large);
    }
  }
</style>
