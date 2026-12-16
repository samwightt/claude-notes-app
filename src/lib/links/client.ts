import { responseMessage, sendJson } from "#lib/http/send-json.js";
import type { SaveResult } from "#lib/http/save-result.js";
import { LINK_SAVE_FAILED, linkSavedMessage } from "#lib/link-url.js";

export type SaveLinkResult = SaveResult;

export async function saveLinkRequest(url: string): Promise<SaveLinkResult> {
  const response = await sendJson("/api/links", { method: "POST", body: { url } });
  if (response.ok) {
    const queued = (response.data as { queued?: unknown } | null)?.queued;
    return { ok: true, message: linkSavedMessage(queued !== false) };
  }
  const message = responseMessage(response.data);
  const clientError = response.status !== null && response.status < 500;
  return { ok: false, error: clientError && message ? message : LINK_SAVE_FAILED };
}
