import { urlFromTransfer } from "#lib/link-url.js";

export type PasteCapture =
  | { kind: "files"; files: File[] }
  | { kind: "url"; url: string }
  | { kind: "text"; text: string };

export type DropCapture =
  | { kind: "files"; files: File[] }
  | { kind: "url"; url: string }
  | { kind: "bad-link" };

type Transfer = Pick<DataTransfer, "files" | "types" | "getData">;

export function hasUriList(transfer: Pick<DataTransfer, "types"> | null) {
  return !!transfer && [...transfer.types].includes("text/uri-list");
}

function fileList(transfer: Pick<DataTransfer, "files">) {
  return [...transfer.files];
}

export function classifyPaste(transfer: Transfer | null): PasteCapture | null {
  if (!transfer) return null;
  const files = fileList(transfer);
  if (files.length > 0) return { kind: "files", files };
  const url = urlFromTransfer(transfer);
  if (url) return { kind: "url", url };
  const text = transfer.getData("text/plain");
  return text.trim() === "" ? null : { kind: "text", text };
}

export function classifyDrop(
  transfer: Transfer | null,
  options: { allowUrl: boolean },
): DropCapture | null {
  if (!transfer) return null;
  const files = fileList(transfer);
  if (files.length > 0) return { kind: "files", files };
  if (!options.allowUrl || !hasUriList(transfer)) return null;
  const url = urlFromTransfer(transfer);
  return url ? { kind: "url", url } : { kind: "bad-link" };
}
