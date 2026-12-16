import { LINK_SAVE_FAILED, linkSavedMessage } from "../link-url.js";

export type SaveLinkResult = { ok: true; message: string } | { ok: false; error: string };

export async function saveLinkRequest(url: string): Promise<SaveLinkResult> {
  try {
    const response = await fetch("/api/links", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const data = (await response.json().catch(() => null)) as {
      queued?: unknown;
      message?: unknown;
    } | null;
    if (response.ok) return { ok: true, message: linkSavedMessage(data?.queued !== false) };
    return {
      ok: false,
      error:
        response.status === 400 && typeof data?.message === "string"
          ? data.message
          : LINK_SAVE_FAILED,
    };
  } catch {
    return { ok: false, error: LINK_SAVE_FAILED };
  }
}
