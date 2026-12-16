import type { Attachment } from "svelte/attachments";

export function attachAction<T extends HTMLElement>(
  action: (element: T) => { destroy?: () => void } | void,
): Attachment<T> {
  return (element) => {
    const result = action(element);
    return () => result?.destroy?.();
  };
}
