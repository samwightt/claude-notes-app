const baseHeaders: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "same-origin",
  "cross-origin-opener-policy": "same-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

const HSTS = "max-age=31536000";

export function securityHeaders(origin: string): Record<string, string> {
  return new URL(origin).protocol === "https:"
    ? { ...baseHeaders, "strict-transport-security": HSTS }
    : baseHeaders;
}

export function applySecurityHeaders(response: Response, origin: string) {
  for (const [name, value] of Object.entries(securityHeaders(origin))) {
    if (!response.headers.has(name)) response.headers.set(name, value);
  }
  return response;
}
