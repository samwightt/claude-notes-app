import { tick } from "svelte";
import type { Attachment } from "svelte/attachments";
import { useActions } from "#lib/actions/use-actions.svelte.js";
import { openPanel, type PanelId } from "./open-panel.svelte.js";

export type CapturePanel = ReturnType<typeof useCapturePanel>;

function remember(set: (element: HTMLElement | undefined) => void): Attachment<HTMLElement> {
  return (element) => {
    set(element);
    return () => set(undefined);
  };
}

export function useCapturePanel(options: {
  id: PanelId;
  open: { actionId: string; label: string; key: string };
  cancel: { actionId: string; label: string };
  onshow?: () => void;
  onclose?: () => void;
}) {
  let opener: HTMLElement | undefined;
  let field: HTMLElement | undefined;
  const isOpen = () => openPanel.current === options.id;

  async function show() {
    options.onshow?.();
    openPanel.current = options.id;
    await tick();
    field?.focus();
  }

  async function close() {
    openPanel.current = null;
    options.onclose?.();
    await tick();
    opener?.focus();
  }

  useActions(() => [
    {
      id: options.open.actionId,
      label: options.open.label,
      keys: [options.open.key],
      run: () => void show(),
      enabled: () => !isOpen(),
    },
    {
      id: options.cancel.actionId,
      label: options.cancel.label,
      keys: ["Escape"],
      layer: "form",
      allowInInputs: true,
      run: () => void close(),
      enabled: isOpen,
    },
  ]);

  return {
    get open() {
      return isOpen();
    },
    show,
    close,
    opener: remember((element) => (opener = element)) as Attachment<HTMLButtonElement>,
    field: remember((element) => (field = element)) as Attachment<HTMLElement>,
  };
}
