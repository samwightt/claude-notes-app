export type JsonResponse = { ok: boolean; status: number | null; data: unknown };

export async function sendJson(
  url: string,
  options: { method: "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; keepalive?: boolean },
): Promise<JsonResponse> {
  try {
    const response = await fetch(url, {
      method: options.method,
      ...(options.body === undefined
        ? {}
        : { headers: { "content-type": "application/json" }, body: JSON.stringify(options.body) }),
      ...(options.keepalive === undefined ? {} : { keepalive: options.keepalive }),
    });
    const data: unknown = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: null, data: null };
  }
}

export function responseMessage(data: unknown) {
  const message = (data as { message?: unknown } | null)?.message;
  return typeof message === "string" ? message : null;
}
