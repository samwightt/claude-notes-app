import type { Attachment } from "svelte/attachments";

export function onBroken(callback: () => void): Attachment<HTMLImageElement> {
  return (img) => {
    if (img.complete && img.naturalWidth === 0) callback();
  };
}
