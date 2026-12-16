<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import UploadToast from "./UploadToast.svelte";
  import { createDragTracker } from "./drag-tracker.js";
  import { useActions } from "#lib/actions/use-actions.svelte.js";
  import { isTypingTarget } from "#lib/actions/registry.js";
  import { classifyDrop, classifyPaste, hasUriList } from "#lib/capture/classify.js";
  import { reportSave, type SaveResult } from "#lib/http/save-result.js";
  import { saveLinkRequest } from "#lib/links/client.js";
  import { createNote } from "#lib/notes/client.js";
  import { toasts as sharedToasts } from "#lib/toast/toasts.svelte.js";
  import {
    createUploadQueue,
    hasFiles,
    xhrUpload,
    type Uploader as UploadFile,
  } from "./upload-queue.svelte.js";

  type Props = {
    dragging?: boolean;
    overlay?: boolean;
    save?: (url: string) => Promise<SaveResult>;
    saveNote?: (body: string) => Promise<SaveResult>;
    toasts?: Pick<typeof sharedToasts, "success" | "error" | "note">;
    upload?: UploadFile;
    captureText?: boolean;
    chooseAction?: boolean;
  };
  let {
    dragging = $bindable(false),
    overlay = true,
    save = saveLinkRequest,
    saveNote = createNote,
    toasts = sharedToasts,
    upload,
    captureText = true,
    chooseAction = true,
  }: Props = $props();

  const defaultUpload = xhrUpload();

  const retried = new Set<number>();

  const queue = createUploadQueue({
    onRetry: (id) => retried.add(id),
    upload: (file, onProgress) => (upload ?? defaultUpload)(file, onProgress),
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

  async function capture(result: Promise<SaveResult>) {
    if (reportSave(await result, toasts)) await invalidateAll().catch(() => undefined);
  }

  let input = $state<HTMLInputElement>();
  const drag = createDragTracker((active) => (dragging = active));

  useActions(() => [
    {
      id: "upload.choose",
      label: "Upload images",
      keys: ["u"],
      run: choose,
      enabled: () => chooseAction,
    },
  ]);

  function onPaste(event: ClipboardEvent) {
    if (isTypingTarget(event.target)) return;
    const captured = classifyPaste(event.clipboardData);
    if (!captured || (!captureText && captured.kind !== "files")) return;
    event.preventDefault();
    if (captured.kind === "files") queue.add(captured.files);
    else if (captured.kind === "url") void capture(save(captured.url));
    else void capture(saveNote(captured.text));
  }

  function acceptsUrl(transfer: DataTransfer | null, target: EventTarget | null) {
    return !internalDrag && !isTypingTarget(target) && hasUriList(transfer);
  }

  function onDragEnter(event: DragEvent) {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    drag.enter();
  }

  function onDragOver(event: DragEvent) {
    if (!hasFiles(event.dataTransfer) && !(captureText && acceptsUrl(event.dataTransfer, event.target)))
      return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  }

  function onDragLeave(event: DragEvent) {
    drag.leave(event.relatedTarget);
  }

  function onDrop(event: DragEvent) {
    const urlAllowed = captureText && acceptsUrl(event.dataTransfer, event.target);
    internalDrag = false;
    const captured = classifyDrop(event.dataTransfer, { allowUrl: urlAllowed });
    if (!captured || (!captureText && captured.kind !== "files")) return;
    event.preventDefault();
    if (captured.kind === "files") {
      drag.reset();
      queue.add(captured.files);
    } else if (captured.kind === "url") void capture(save(captured.url));
    else toasts.error("Drop a single http or https link");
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
