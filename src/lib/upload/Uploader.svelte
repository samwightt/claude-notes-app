<script lang="ts">
  import { MediaQuery } from "svelte/reactivity";
  import type { Snippet } from "svelte";
  import { invalidateAll } from "$app/navigation";
  import UploadToast from "./UploadToast.svelte";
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

  const touch = new MediaQuery("(pointer: coarse)");

  type Props = {
    dragging?: boolean;
    overlay?: boolean;
    toolbar?: boolean;
    children?: Snippet;
  };
  let { dragging = $bindable(false), overlay = true, toolbar = true, children }: Props = $props();

  let input = $state<HTMLInputElement>();
  const drag = createDragTracker((active) => (dragging = active));

  useActions(() => [
    {
      id: "upload.choose",
      label: "Upload images",
      keys: ["u"],
      run: choose,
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

  export function choose() {
    input?.click();
  }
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

{#if toolbar}
<div class="toolbar">
  <button type="button" onclick={choose}>Upload images</button>
  {@render children?.()}
  {#if !touch.current}
    <span class="hint">or paste, or drop files anywhere on the page</span>
  {/if}
</div>
{/if}

{#if dragging && overlay}
  <div class="drop" role="presentation" aria-hidden="true">Drop images to upload</div>
{/if}

<UploadToast
  entries={queue.entries}
  dismiss={queue.dismiss}
  clearFinished={queue.clearFinished}
  retry={queue.retry}
  retryFailed={queue.retryFailed}
/>

<style>
  .toolbar {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex-wrap: wrap;
    margin-bottom: var(--space-2);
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
</style>
