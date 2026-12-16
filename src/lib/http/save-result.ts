export type SaveResult = { ok: true; message: string } | { ok: false; error: string };

export type SaveToasts = {
  success: (message: string) => unknown;
  error: (message: string) => unknown;
};

export function reportSave(result: SaveResult, toasts: SaveToasts) {
  if (result.ok) toasts.success(result.message);
  else toasts.error(result.error);
  return result.ok;
}
