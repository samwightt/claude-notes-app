import { tick, untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import { useActions } from "#lib/actions/use-actions.svelte.js";
import type { Action } from "#lib/actions/registry.js";
import { openPanel, type PanelId } from "./open-panel.svelte.js";

export type CapturePanel = ReturnType<typeof useCapturePanel>;

function remember<T extends HTMLElement>(
  get: () => T | undefined,
  set: (element: T | undefined) => void,
): Attachment<T> {
  return (element) => {
    set(element);
    return () => {
      if (get() === element) set(undefined);
    };
  };
}

export function useCapturePanel(options: {
  id: PanelId;
  open: Pick<Action, "id" | "label" | "keys">;
  cancel: Pick<Action, "id" | "label" | "keys" | "layer">;
  isDirty?: () => boolean;
  onshow?: () => void;
  onclose?: () => void;
}) {
  let opener: HTMLElement | undefined;
  let field: HTMLElement | undefined;
  const isOpen = () => openPanel.current === options.id;

  async function show() {
    options.onshow?.();
    openPanel.dirty = false;
    openPanel.current = options.id;
    await tick();
    field?.focus();
  }

  async function close() {
    openPanel.current = null;
    openPanel.dirty = false;
    await tick();
    opener?.focus();
  }

  let wasOpen = false;
  $effect(() => {
    const now = isOpen();
    if (wasOpen && !now) untrack(() => options.onclose?.());
    wasOpen = now;
  });

  $effect(() => {
    if (isOpen()) openPanel.dirty = options.isDirty?.() ?? false;
  });

  useActions(() => [
    { ...options.open, run: () => void show(), enabled: () => !isOpen() },
    {
      ...options.cancel,
      allowInInputs: true,
      run: () => void close(),
      enabled: isOpen,
    },
  ]);

  return {
    get open() {
      return isOpen();
    },
    get acceptsPaste() {
      return openPanel.current === null || !openPanel.dirty;
    },
    show,
    close,
    opener: remember<HTMLButtonElement>(
      () => opener as HTMLButtonElement | undefined,
      (element) => (opener = element),
    ),
    field: remember<HTMLElement>(
      () => field,
      (element) => (field = element),
    ),
  };
}
