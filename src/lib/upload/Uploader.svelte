<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { createDragTracker } from "./drag-tracker.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { isTypingTarget } from "#lib/actions/registry.js";
  import {
    createUploadQueue,
    filesFromTransfer,
    hasFiles,
    xhrUpload,
  } from "./upload-queue.svelte.js";

  const queue = createUploadQueue({
    upload: xhrUpload(),
    onSettled: () => void invalidateAll(),
  });

  let input = $state<HTMLInputElement>();
  let dragging = $state(false);
  const drag = createDragTracker((active) => (dragging = active));

  useActions(() => [
    {
      id: "upload.choose",
      label: "Upload images",
      keys: ["u"],
      run: () => input?.click(),
    },
  ]);

  function onPaste(event: ClipboardEvent) {
    if (isTypingTarget(event.target)) return;
    const files = filesFromTransfer(event.clipboardData);
    if (files.length === 0) return;
    event.preventDefault();
    queue.add(files);
  }

  function onDragEnter(event: DragEvent) {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    drag.enter();
  }

  function onDragOver(event: DragEvent) {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  }

  function onDragLeave(event: DragEvent) {
    drag.leave(event.relatedTarget);
  }

  function onDrop(event: DragEvent) {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    drag.reset();
    queue.add(filesFromTransfer(event.dataTransfer));
  }

  function onChoose() {
    if (!input) return;
    queue.add([...(input.files ?? [])]);
    input.value = "";
  }

  const finished = $derived(
    queue.entries.some((entry) => entry.status === "done" || entry.status === "error"),
  );
</script>

<svelte:window
  onpaste={onPaste}
  ondragenter={onDragEnter}
  ondragover={onDragOver}
  ondragleave={onDragLeave}
  ondrop={onDrop}
  ondragend={drag.reset}
  onblur={drag.reset}
/>

<input
  bind:this={input}
  type="file"
  accept="image/*"
  multiple
  hidden
  data-testid="upload-input"
  onchange={onChoose}
/>

<div class="toolbar">
  <button type="button" onclick={() => input?.click()}>Upload images</button>
  <span class="hint">or paste, or drop files anywhere on the page</span>
</div>

{#if dragging}
  <div class="drop" role="presentation" aria-hidden="true">Drop images to upload</div>
{/if}

{#if queue.entries.length > 0}
  <ul class="uploads" aria-label="Uploads">
    {#each queue.entries as entry (entry.id)}
      <li data-status={entry.status}>
        <span class="name">{entry.name}</span>
        {#if entry.status === "error"}
          <span class="error" role="alert">{entry.error}</span>
          <button type="button" class="plain" onclick={() => queue.dismiss(entry.id)}>Dismiss</button>
        {:else if entry.status === "done"}
          <span class="state">Uploaded</span>
        {:else if entry.status === "queued"}
          <span class="state">Waiting</span>
        {:else}
          <progress aria-label="Uploading {entry.name}" max="1" value={entry.progress}></progress>
        {/if}
      </li>
    {/each}
  </ul>
  {#if finished}
    <button type="button" class="plain clear" onclick={() => queue.clearFinished()}>
      Clear finished
    </button>
  {/if}
{/if}

<style>
  .toolbar {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-bottom: var(--space-2);
  }

  .toolbar button {
    padding: var(--space-1) var(--space-3);
  }

  .hint {
    color: var(--color-text-muted);
  }

  .drop {
    position: fixed;
    inset: var(--space-2);
    z-index: 10;
    display: grid;
    place-items: center;
    border: 2px dashed var(--color-accent);
    border-radius: var(--radius);
    background: var(--color-overlay);
    color: var(--color-accent);
    font-size: var(--font-size-large);
    font-weight: bold;
    pointer-events: none;
  }

  .uploads {
    list-style: none;
    margin: 0 0 var(--space-2);
    padding: 0;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
  }

  li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
  }

  li + li {
    border-top: 1px solid var(--color-border);
  }

  .name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .state {
    color: var(--color-text-muted);
  }

  .error {
    color: var(--color-error);
  }

  progress {
    width: 120px;
    accent-color: var(--color-accent);
  }

  .plain {
    background: var(--color-surface-raised);
    color: var(--color-text);
    font-weight: normal;
    padding: 0 var(--space-2);
  }

  .clear {
    margin-bottom: var(--space-2);
  }
</style>
