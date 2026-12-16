<script lang="ts">
  import { tick, untrack } from "svelte";
  import { invalidateAll } from "$app/navigation";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { toasts } from "#lib/toast/toasts.svelte.js";
  import { IMAGE_DESCRIPTION_MAX, IMAGE_TITLE_MAX } from "./image-text.js";
  import { saveImageText } from "./image-text-client.js";

  type Props = {
    id: string;
    title: string | null;
    description: string | null;
    save?: (id: string, text: { title: string; description: string }) => Promise<boolean>;
  };
  let { id, title, description, save = saveImageText }: Props = $props();

  let editing = $state(false);
  let saving = $state(false);
  let titleDraft = $state("");
  let descriptionDraft = $state("");
  let titleInput = $state<HTMLInputElement>();
  let form = $state<HTMLFormElement>();

  async function startEditing() {
    if (editing) return;
    titleDraft = untrack(() => title ?? "");
    descriptionDraft = untrack(() => description ?? "");
    editing = true;
    await tick();
    titleInput?.focus();
  }

  function cancel() {
    editing = false;
  }

  async function submit(event?: Event) {
    event?.preventDefault();
    if (saving) return;
    const changed =
      titleDraft.trim() !== (title ?? "") || descriptionDraft.trim() !== (description ?? "");
    if (!changed) {
      editing = false;
      return;
    }
    saving = true;
    const ok = await save(id, { title: titleDraft, description: descriptionDraft });
    saving = false;
    if (!ok) {
      toasts.error("Could not save your changes. They are still here, so try again.");
      return;
    }
    editing = false;
    await invalidateAll();
  }

  useActions(() => [
    {
      id: "detail.edit-text",
      label: "Edit title and description",
      keys: ["e"],
      run: () => void startEditing(),
      enabled: () => !editing,
    },
    {
      id: "detail.cancel-edit-text",
      label: "Cancel editing the title and description",
      keys: ["Escape"],
      layer: "form",
      run: cancel,
      enabled: () => editing,
      allowInInputs: true,
    },
  ]);
</script>

<section aria-label="Title and description">
  {#if editing}
    <form bind:this={form} onsubmit={submit}>
      <label class="field-label" for="image-title">Title</label>
      <input
        id="image-title"
        bind:this={titleInput}
        bind:value={titleDraft}
        maxlength={IMAGE_TITLE_MAX}
        placeholder="Add a title"
      />
      <label class="field-label" for="image-description">Description</label>
      <textarea
        id="image-description"
        bind:value={descriptionDraft}
        maxlength={IMAGE_DESCRIPTION_MAX}
        rows="4"
        placeholder="Add a description"
        onkeydown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) form?.requestSubmit();
        }}
      ></textarea>
      <div class="actions">
        <button type="submit" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
        <button type="button" class="secondary" onclick={cancel}>Cancel</button>
      </div>
    </form>
  {:else}
    <button type="button" class="reader" onclick={startEditing} title="Edit title and description">
      <span class="field-label">Title</span>
      <span class="value" class:empty={!title}>{title ?? "Add a title"}</span>
      <span class="field-label">Description</span>
      <span class="value description" class:empty={!description}
        >{description ?? "Add a description"}</span
      >
    </button>
  {/if}
</section>

<style>
  section {
    margin-bottom: var(--space-3);
  }

  form {
    display: grid;
    gap: var(--space-1);
  }

  .actions {
    display: flex;
    gap: var(--space-2);
    margin-top: var(--space-1);
  }

  .reader {
    display: grid;
    justify-content: start;
    justify-items: start;
    gap: var(--space-1);
    width: 100%;
    padding: var(--space-1) var(--space-2);
    border: 1px dashed color-mix(in srgb, var(--color-text-muted) 45%, transparent);
    background: transparent;
    box-shadow: none;
    color: var(--color-text);
    font: inherit;
    text-align: left;
  }

  .reader:hover,
  .reader:focus-visible {
    border-style: solid;
    border-color: var(--color-border);
    background: var(--color-surface-raised);
  }

  .value {
    overflow-wrap: anywhere;
  }

  .description {
    white-space: pre-wrap;
  }

  .empty {
    color: var(--color-text-muted);
  }
</style>
