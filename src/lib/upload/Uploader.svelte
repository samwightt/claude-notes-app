<script lang="ts">
  import type { Snippet } from "svelte";
  import { invalidateAll } from "$app/navigation";
  import UploadToast from "./UploadToast.svelte";
  import { createDragTracker } from "./drag-tracker.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { isTypingTarget } from "#lib/actions/registry.js";
  import { saveLinkRequest, type SaveLinkResult } from "#lib/links/client.js";
  import { saveNoteRequest, type SaveNoteResult } from "#lib/notes/client.js";
  import { urlFromTransfer } from "#lib/link-url.js";
  import { toasts as sharedToasts } from "#lib/toast/toasts.svelte.js";
  import {
    createUploadQueue,
    filesFromTransfer,
    hasFiles,
    xhrUpload,
  } from "./upload-queue.svelte.js";

  type Props = {
    dragging?: boolean;
    overlay?: boolean;
    toolbar?: boolean;
    children?: Snippet;
    save?: (url: string) => Promise<SaveLinkResult>;
    saveNote?: (body: string) => Promise<SaveNoteResult>;
    toasts?: Pick<typeof sharedToasts, "success" | "error" | "note">;
  };
  let {
    dragging = $bindable(false),
    overlay = true,
    toolbar = true,
    children,
    save = saveLinkRequest,
    saveNote = saveNoteRequest,
    toasts = sharedToasts,
  }: Props = $props();

  const retried = new Set<number>();

  const queue = createUploadQueue({
    onRetry: (id) => retried.add(id),
    upload: xhrUpload(),
    onSettled: ({ succeeded }) => {
      if (succeeded > 0) toasts.note("success", succeeded === 1 ? "Uploaded 1 image" : `Uploaded ${succeeded} images`);
      void invalidateAll();
    },
    onFailed: (entry, file) =>
      toasts.note(
        "error",
        `Upload failed: ${entry.name}: ${entry.error}`,
        { label: "Retry", run: () => retryFromHistory(entry.id, file) },
        () => queue.entries.some((candidate) => candidate.id === entry.id && candidate.status === "error"),
      ),
  });

  function retryFromHistory(id: number, file: File) {
    if (retried.has(id)) return;
    const current = queue.entries.find((candidate) => candidate.id === id);
    if (!current) {
      retried.add(id);
      return queue.add([file]);
    }
    if (current.status === "error") queue.retry(id);
  }

  let internalDrag = false;

  async function saveText(body: string) {
    const result = await saveNote(body);
    if (!result.ok) return toasts.error(result.error);
    toasts.success("Note saved");
    await invalidateAll().catch(() => undefined);
  }

  async function saveUrl(url: string) {
    const result = await save(url);
    if (!result.ok) return toasts.error(result.error);
    toasts.success(result.message);
    await invalidateAll().catch(() => undefined);
  }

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
    if (files.length > 0) {
      event.preventDefault();
      queue.add(files);
      return;
    }
    const url = urlFromTransfer(event.clipboardData);
    if (url) {
      event.preventDefault();
      void saveUrl(url);
      return;
    }
    const text = event.clipboardData?.getData("text/plain") ?? "";
    if (text.trim() === "") return;
    event.preventDefault();
    void saveText(text);
  }

  function hasUrl(transfer: DataTransfer | null, target: EventTarget | null) {
    return !internalDrag && !isTypingTarget(target) && !!transfer && [...transfer.types].includes("text/uri-list");
  }

  function onDragEnter(event: DragEvent) {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    drag.enter();
  }

  function onDragOver(event: DragEvent) {
    if (!hasFiles(event.dataTransfer) && !hasUrl(event.dataTransfer, event.target)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  }

  function onDragLeave(event: DragEvent) {
    drag.leave(event.relatedTarget);
  }

  function onDrop(event: DragEvent) {
    const acceptsUrl = hasUrl(event.dataTransfer, event.target);
    internalDrag = false;
    if (!hasFiles(event.dataTransfer)) {
      if (!acceptsUrl) return;
      event.preventDefault();
      const url = urlFromTransfer(event.dataTransfer);
      if (url) void saveUrl(url);
      else toasts.error("Drop a single http or https link");
      return;
    }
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
  ondragstart={() => (internalDrag = true)}
  ondragend={() => {
    internalDrag = false;
    drag.reset();
  }}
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
  <span class="hint">or paste, or drop files anywhere on the page</span>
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

  @media (pointer: coarse) {
    .hint {
      display: none;
    }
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
