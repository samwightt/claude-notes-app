import { deserialize } from "$app/forms";

export type SaveLinkResult = { ok: true; message?: string } | { ok: false; error: string };

export async function saveLinkRequest(url: string): Promise<SaveLinkResult> {
  const body = new FormData();
  body.set("url", url);
  try {
    const response = await fetch("/?/addLink", {
      method: "POST",
      body,
      headers: { "x-sveltekit-action": "true" },
    });
    const result = deserialize(await response.text());
    if (result.type === "success") {
      const form = (result.data as { form?: { message?: unknown } } | undefined)?.form;
      return { ok: true, message: typeof form?.message === "string" ? form.message : undefined };
    }
    if (result.type === "failure") {
      const errors = (result.data as { form?: { errors?: { url?: string[] } } } | undefined)?.form
        ?.errors;
      return { ok: false, error: errors?.url?.[0] ?? "Could not save the link" };
    }
  } catch {
    return { ok: false, error: "Could not save the link" };
  }
  return { ok: false, error: "Could not save the link" };
}
